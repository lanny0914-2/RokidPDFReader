import './style.css'
import { registerPlugin } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { getSupersample, getTargetSize } from './lib/pdfMath'

const Storage = registerPlugin<{
  listDir: (opts: { path: string }) => Promise<{ items: DirItem[] }>
}>('Storage')

const PdfNative = registerPlugin<{
  open: (opts: { path: string }) => Promise<{ pageCount: number }>
  renderPage: (opts: {
    page: number
    maxWidth: number
    maxHeight: number
    jpegQuality?: number
  }) => Promise<{ data: string; width: number; height: number; page: number }>
  close: () => Promise<void>
}>('PdfNative')

type DirItem = { name: string; path: string; isDir: boolean; size: number }

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('#app not found')

const SCREEN_DEAD_ZONE_PERCENT = 20
document.documentElement.style.setProperty('--dead-zone-bottom', `${SCREEN_DEAD_ZONE_PERCENT}vh`)

app.innerHTML = `
  <div class="wrap">
    <h1>Rokid PDF Reader (MVP)</h1>

    <div class="row">
      <button id="refresh">Refresh</button>
      <button id="prev" disabled>Prev</button>
      <button id="next" disabled>Next</button>
      <button id="zoomOut" disabled>-</button>
      <button id="zoomIn" disabled>+</button>
      <span id="zoomLabel" class="zoomLabel">100%</span>
      <span id="status">No file loaded</span>
    </div>

    <div id="library" class="library"></div>

    <div id="pdfArea" class="canvasWrap" tabindex="0">
      <canvas id="pdfCanvas"></canvas>
    </div>

    <button id="focusToggle" class="focusToggle">Focus PDF</button>
  </div>
`

const refreshBtn = document.getElementById('refresh') as HTMLButtonElement
const prevBtn = document.getElementById('prev') as HTMLButtonElement
const nextBtn = document.getElementById('next') as HTMLButtonElement
const zoomOutBtn = document.getElementById('zoomOut') as HTMLButtonElement
const zoomInBtn = document.getElementById('zoomIn') as HTMLButtonElement
const focusToggleBtn = document.getElementById('focusToggle') as HTMLButtonElement
const statusEl = document.getElementById('status') as HTMLSpanElement
const zoomLabel = document.getElementById('zoomLabel') as HTMLSpanElement
const libraryEl = document.getElementById('library') as HTMLDivElement
const pdfArea = document.getElementById('pdfArea') as HTMLDivElement
const canvas = document.getElementById('pdfCanvas') as HTMLCanvasElement
const ctxMaybe = canvas.getContext('2d')
if (!ctxMaybe) throw new Error('2D canvas context not available')
const ctx: CanvasRenderingContext2D = ctxMaybe

type FocusMode = 'menu' | 'pdf'
let focusMode: FocusMode = 'menu'

let currentPath = '/storage/emulated/0'
let selectedIndex = 0

let pageCount = 0
let pageNum = 1
let scale = 1.0
let pageRenderBusy = false
let pageTurnLock = false
let queuedPageNav: { target: number; scrollToBottom: boolean; forceRender: boolean } | null = null
let renderToken = 0
let zoomRenderTimer: number | null = null
let pageRenderTimer: number | null = null
let pendingPageTarget: number | null = null

const SAFE_MODE_FROM_PAGE = 4
const HEAVY_PAGE_MAX_ZOOM = 1.25
const MIN_ZOOM = 0.6
const MAX_ZOOM = 1.6
const ZOOM_RENDER_DEBOUNCE_MS = 130
const PAGE_RENDER_DEBOUNCE_MS = 130
const heavyPages = new Set<number>()

function updateZoomLabel() {
  zoomLabel.textContent = `${Math.round(scale * 100)}%`
}

function setStatus(msg: string) {
  statusEl.textContent = msg
  console.log('[Status]', msg)
}

async function appendLog(line: string) {
  try {
    const ts = new Date().toISOString()
    await Filesystem.appendFile({
      path: 'error-log.txt',
      data: `[${ts}] ${line}\n`,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    })
  } catch {
    // ignore logging failures
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

function showErr(label: string, e: any) {
  const msg = e?.message ?? String(e)
  const stack = (e?.stack ?? '').toString()
  console.error(label, e)
  appendLog(`${label}: ${msg}\n${stack}`)

  setStatus(`${label}: ${msg}`)
  // Ensure errors are visible even when PDF mode hides the library/top row.
  const wrap = document.querySelector('.wrap')
  if (wrap) {
    wrap.classList.remove('pdfLoaded')
    wrap.classList.remove('pdfFocus')
  }
  libraryEl.innerHTML = `
    <div style="padding:8px;">
      <div><b>${label}</b></div>
      <div style="margin-top:6px;"><code>${escapeHtml(msg)}</code></div>
      ${stack ? `<pre style="white-space:pre-wrap;margin-top:10px;">${escapeHtml(stack)}</pre>` : ''}
    </div>
  `
}

window.addEventListener('error', ev => showErr('JS ERROR', (ev as any).error ?? ev))
window.addEventListener('unhandledrejection', ev => showErr('PROMISE REJECTION', (ev as any).reason ?? ev))

function setControls(enabled: boolean) {
  prevBtn.disabled = !enabled
  nextBtn.disabled = !enabled
  zoomOutBtn.disabled = !enabled
  zoomInBtn.disabled = !enabled
}

function getSelectableButtons(): HTMLButtonElement[] {
  if (focusMode !== 'menu') return []

  const rowButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.row button')).filter(
    b => !b.disabled
  )
  const listButtons = Array.from(
    libraryEl.querySelectorAll<HTMLButtonElement>('button.navItem, button.dirItem, button.pdfItem')
  ).filter(b => b.offsetParent !== null)

  return [focusToggleBtn, ...rowButtons, ...listButtons]
}

function applySelection(index: number) {
  const buttons = getSelectableButtons()
  if (buttons.length === 0) return

  selectedIndex = Math.max(0, Math.min(index, buttons.length - 1))
  buttons.forEach((b, i) => b.classList.toggle('selected', i === selectedIndex))
  buttons[selectedIndex].scrollIntoView({ block: 'nearest' })
}

function getRowButtons(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('.row button')).filter(b => !b.disabled)
}

function getListButtons(): HTMLButtonElement[] {
  return Array.from(
    libraryEl.querySelectorAll<HTMLButtonElement>('button.navItem, button.dirItem, button.pdfItem')
  ).filter(b => b.offsetParent !== null)
}

function selectFirstRowButton() {
  const row = getRowButtons()
  if (row.length) applySelection(1)
}

function selectFirstListButton() {
  const row = getRowButtons()
  const list = getListButtons()
  if (list.length) applySelection(1 + row.length)
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = dataUrl
  })
}

function isSafePage(num: number) {
  return num >= SAFE_MODE_FROM_PAGE || heavyPages.has(num)
}


async function renderNativePage(num: number, forceSafe = false) {
  const token = ++renderToken

  let effectiveZoom = scale
  if ((isSafePage(num) || forceSafe) && effectiveZoom > HEAVY_PAGE_MAX_ZOOM) {
    effectiveZoom = HEAVY_PAGE_MAX_ZOOM
    scale = effectiveZoom
    updateZoomLabel()
    setStatus(`Zoom capped to ${Math.round(effectiveZoom * 100)}% for stability on this page`)
  }

  const target = getTargetSize(isSafePage(num), effectiveZoom)
  const supersample = getSupersample(effectiveZoom)
  if (forceSafe && !target.safe) {
    const safeTarget = getTargetSize(true, effectiveZoom)
    target.maxWidth = safeTarget.maxWidth
    target.maxHeight = safeTarget.maxHeight
    target.quality = 58
  }

  const modeNote = isSafePage(num) || forceSafe ? ' [safe page]' : ''
  setStatus(`Rendering page ${num}/${pageCount}...${modeNote}`)

  const startedAt = performance.now()
  const res = await PdfNative.renderPage({
    page: num,
    maxWidth: Math.round(target.maxWidth * supersample),
    maxHeight: Math.round(target.maxHeight * supersample),
    jpegQuality: target.quality,
  })

  if (token !== renderToken) return

  const img = await loadImage(`data:image/jpeg;base64,${res.data}`)
  if (token !== renderToken) return

  const displayWidth = Math.max(1, Math.round(res.width / supersample))
  const displayHeight = Math.max(1, Math.round(res.height / supersample))
  canvas.width = displayWidth
  canvas.height = displayHeight
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, displayWidth, displayHeight)

  const elapsedMs = Math.round(performance.now() - startedAt)
  setStatus(`Page ${num}/${pageCount} - Zoom ${Math.round(scale * 100)}% (${elapsedMs}ms)${modeNote}`)
}

async function renderPage(num: number) {
  if (pageCount <= 0) return

  try {
    await renderNativePage(num, false)
  } catch (e) {
    // If a normal page render fails, retry in safe mode for this page.
    if (!isSafePage(num)) {
      heavyPages.add(num)
      try {
        await renderNativePage(num, true)
        return
      } catch (e2) {
        showErr('NATIVE PDF RENDER ERROR', e2)
        return
      }
    }
    showErr('NATIVE PDF RENDER ERROR', e)
  }
}

async function openPdfFromPath(path: string) {
  try {
    setStatus(`Opening: ${path}`)
    await PdfNative.close().catch(() => {})
    if (pageRenderTimer !== null) {
      window.clearTimeout(pageRenderTimer)
      pageRenderTimer = null
    }
    pendingPageTarget = null

    const res = await PdfNative.open({ path })
    pageCount = res.pageCount
    pageNum = 1
    scale = 1.0
    heavyPages.clear()
    updateZoomLabel()
    setControls(pageCount > 0)

    await renderPage(pageNum)

    const wrap = document.querySelector('.wrap')
    if (wrap) wrap.classList.add('pdfLoaded')
    setFocusMode('pdf')
  } catch (e: any) {
    console.error(e)
    setStatus(`Open fail: ${e?.message ?? String(e)}`)
  }
}

async function gotoPage(target: number, scrollToBottom = false, forceRender = false) {
  if (pageCount <= 0) return

  const clamped = Math.max(1, Math.min(target, pageCount))
  if (clamped === pageNum && !pageRenderBusy && !forceRender) return

  if (pageRenderBusy) {
    queuedPageNav = { target: clamped, scrollToBottom, forceRender }
    return
  }

  pageRenderBusy = true
  try {
    pageNum = clamped
    await renderPage(pageNum)

    if (scrollToBottom) {
      pdfArea.scrollTop = Math.max(0, pdfArea.scrollHeight - pdfArea.clientHeight)
    } else {
      pdfArea.scrollTop = 0
    }
  } finally {
    pageRenderBusy = false
  }

  if (queuedPageNav) {
    const nextNav = queuedPageNav
    queuedPageNav = null
    await gotoPage(nextNav.target, nextNav.scrollToBottom, nextNav.forceRender)
  }
}

async function handlePdfVerticalScroll(delta: number) {
  if (pageCount <= 0 || pageRenderBusy) return

  const threshold = 10
  const atTop = pdfArea.scrollTop <= threshold
  const atBottom = pdfArea.scrollTop + pdfArea.clientHeight >= pdfArea.scrollHeight - threshold

  if (delta > 0 && atBottom && pageNum < pageCount && !pageTurnLock) {
    pageTurnLock = true
    try {
      await gotoPage(pageNum + 1, false)
    } finally {
      setTimeout(() => {
        pageTurnLock = false
      }, 350)
    }
    return
  }

  if (delta < 0 && atTop && pageNum > 1 && !pageTurnLock) {
    pageTurnLock = true
    try {
      await gotoPage(pageNum - 1, true)
    } finally {
      setTimeout(() => {
        pageTurnLock = false
      }, 350)
    }
    return
  }

  pdfArea.scrollBy({ top: delta, behavior: 'auto' })
}

function setFocusMode(mode: FocusMode) {
  focusMode = mode

  const wrap = document.querySelector('.wrap')
  if (wrap) wrap.classList.toggle('pdfFocus', focusMode === 'pdf')

  focusToggleBtn.textContent = focusMode === 'pdf' ? 'Focus Menu' : 'Focus PDF'

  if (mode === 'pdf') {
    for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('button.selected'))) {
      b.classList.remove('selected')
    }
    pdfArea.scrollIntoView({ block: 'start' })
    pdfArea.focus()
    setStatus('PDF focus: D-pad scrolls. Press Enter for menu focus.')
  } else {
    refreshBtn.scrollIntoView({ block: 'start' })
    applySelection(selectedIndex)
    setStatus(pageCount > 0 ? `Menu focus: Page ${pageNum}/${pageCount}` : 'Menu focus')
  }
}

function scheduleZoomRender() {
  if (zoomRenderTimer !== null) {
    window.clearTimeout(zoomRenderTimer)
  }

  zoomRenderTimer = window.setTimeout(() => {
    zoomRenderTimer = null
    void gotoPage(pageNum, false, true)
  }, ZOOM_RENDER_DEBOUNCE_MS)
}

function getEffectivePageTarget() {
  if (pendingPageTarget !== null) return pendingPageTarget
  if (queuedPageNav) return queuedPageNav.target
  return pageNum
}

function schedulePageRender(target: number) {
  if (pageCount <= 0) return

  pendingPageTarget = Math.max(1, Math.min(target, pageCount))
  setStatus(`Queued page ${pendingPageTarget}/${pageCount}`)

  if (pageRenderTimer !== null) {
    window.clearTimeout(pageRenderTimer)
  }

  pageRenderTimer = window.setTimeout(() => {
    const nextTarget = pendingPageTarget
    pendingPageTarget = null
    pageRenderTimer = null
    if (nextTarget !== null) {
      void gotoPage(nextTarget)
    }
  }, PAGE_RENDER_DEBOUNCE_MS)
}

async function refreshLibrary() {
  setStatus(`Listing: ${currentPath}`)

  try {
    const res = await Storage.listDir({ path: currentPath })

    const dirs = res.items.filter(i => i.isDir).sort((a, b) => a.name.localeCompare(b.name))
    const pdfs = res.items
      .filter(i => !i.isDir && i.name.toLowerCase().endsWith('.pdf'))
      .sort((a, b) => a.name.localeCompare(b.name))

    libraryEl.innerHTML = [
      currentPath !== '/storage/emulated/0' ? `<button class="navItem" data-up="1">Up</button>` : '',
      ...dirs.map(d => `<button class="dirItem" data-path="${encodeURIComponent(d.path)}">[DIR] ${d.name}</button>`),
      ...pdfs.map(f => `<button class="pdfItem" data-path="${encodeURIComponent(f.path)}">[PDF] ${f.name}</button>`),
    ].join('')

    const upBtn = libraryEl.querySelector<HTMLButtonElement>('button.navItem[data-up="1"]')
    if (upBtn) {
      upBtn.addEventListener('click', async () => {
        currentPath = currentPath.replace(/\/+$/, '')
        const idx = currentPath.lastIndexOf('/')
        currentPath = idx > 0 ? currentPath.slice(0, idx) : '/storage/emulated/0'
        await refreshLibrary()
      })
    }

    for (const btn of Array.from(libraryEl.querySelectorAll<HTMLButtonElement>('button.dirItem'))) {
      btn.addEventListener('click', async () => {
        currentPath = decodeURIComponent(btn.dataset.path || currentPath)
        await refreshLibrary()
      })
    }

    for (const btn of Array.from(libraryEl.querySelectorAll<HTMLButtonElement>('button.pdfItem'))) {
      btn.addEventListener('click', async () => {
        const path = decodeURIComponent(btn.dataset.path || '')
        await openPdfFromPath(path)
      })
    }

    if (dirs.length === 0 && pdfs.length === 0) {
      setStatus('Folder is empty')
    }
  } catch (e: any) {
    console.error(e)
    setStatus(`Could not read folder: ${e?.message ?? String(e)}`)
    libraryEl.innerHTML = '<div>Folder read error.</div>'
    selectedIndex = 0
    applySelection(0)
    return
  }

  applySelection(0)
}

refreshBtn.addEventListener('click', refreshLibrary)
focusToggleBtn.addEventListener('click', () => setFocusMode(focusMode === 'pdf' ? 'menu' : 'pdf'))

prevBtn.addEventListener('click', async () => {
  if (pageCount <= 0) return
  const target = Math.max(1, getEffectivePageTarget() - 1)
  schedulePageRender(target)
})

nextBtn.addEventListener('click', async () => {
  if (pageCount <= 0) return
  const target = Math.min(pageCount, getEffectivePageTarget() + 1)
  schedulePageRender(target)
})

zoomOutBtn.addEventListener('click', async () => {
  if (pageCount <= 0) return
  scale = Math.max(MIN_ZOOM, +(scale - 0.1).toFixed(2))
  updateZoomLabel()
  setStatus(`Zoom ${Math.round(scale * 100)}%`)
  scheduleZoomRender()
})

zoomInBtn.addEventListener('click', async () => {
  if (pageCount <= 0) return
  scale = Math.min(MAX_ZOOM, +(scale + 0.1).toFixed(2))
  updateZoomLabel()
  setStatus(`Zoom ${Math.round(scale * 100)}%`)
  scheduleZoomRender()
})

window.addEventListener('keydown', async e => {
  if (focusMode === 'pdf') {
    const step = 90

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      await handlePdfVerticalScroll(step)
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      await handlePdfVerticalScroll(-step)
      return
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      pdfArea.scrollBy({ left: step, behavior: 'auto' })
      return
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      pdfArea.scrollBy({ left: -step, behavior: 'auto' })
      return
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setFocusMode('menu')
      return
    }
    return
  }

  const buttons = getSelectableButtons()
  if (buttons.length === 0) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    applySelection(selectedIndex + 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    applySelection(selectedIndex - 1)
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    selectFirstRowButton()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    selectFirstListButton()
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    buttons[selectedIndex].click()
  }
})

refreshLibrary()
