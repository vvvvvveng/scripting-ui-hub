import React, { useState, useEffect, useRef, useMemo, useCallback } from "react"
import { createRoot } from "react-dom/client"
import * as jsxRuntime from "react/jsx-runtime"
import { Toaster, toast as sonnerToast } from "sonner"
import { Command } from "cmdk"
import { OTPInput, REGEXP_ONLY_DIGITS, REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp"
import NumberFlow from "@number-flow/react"
import useEmblaCarousel from "embla-carousel-react"
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { DayPicker } from "react-day-picker"
import { zhCN } from "date-fns/locale/zh-CN"
import { useDropzone } from "react-dropzone"
import { useLegacyTable, getCoreRowModel, getSortedRowModel, getFilteredRowModel } from "@tanstack/react-table/legacy"
import { flexRender } from "@tanstack/react-table"
import {
  useFloating, useClick, useHover, useDismiss, useRole, useInteractions,
  FloatingPortal, offset, flip, shift, autoUpdate,
} from "@floating-ui/react"

import * as sonnerNs from "sonner"
import * as cmdkNs from "cmdk"
import * as inputOtpNs from "input-otp"
import * as numberFlowNs from "@number-flow/react"
import * as emblaNs from "embla-carousel-react"
import * as dndCoreNs from "@dnd-kit/core"
import * as dndSortableNs from "@dnd-kit/sortable"
import * as dndUtilitiesNs from "@dnd-kit/utilities"
import * as dayPickerNs from "react-day-picker"
import * as dropzoneNs from "react-dropzone"
import * as tanstackNs from "@tanstack/react-table"
import * as floatingUiNs from "@floating-ui/react"

// @ts-ignore CSS imported as string via esbuild text loader
import dayPickerCss from "react-day-picker/style.css"
// @ts-ignore
import hubCss from "./hub.css"

const MANIFEST = (window as any).__UICENTER_MANIFEST__ || { buildId: "dev", libs: {} }

function ensureStyle(id: string, cssText: string) {
  if (document.getElementById(id)) return
  const el = document.createElement("style")
  el.id = id
  el.textContent = cssText
  document.head.appendChild(el)
}
ensureStyle("uicenter-daypicker-style", String(dayPickerCss))
ensureStyle("uicenter-hub-style", String(hubCss))

type Listener = (e: any) => void
const listeners = new Set<Listener>()

function emit(slot: string | undefined, type: string, data?: Record<string, any>) {
  const payload = { source: "uicenter", slot: slot || "", type, ...(data || {}) }
  for (const fn of Array.from(listeners)) {
    try { fn(payload) } catch (e) {}
  }
  try {
    const wh = (window as any).webkit
    if (wh && wh.messageHandlers && wh.messageHandlers.uiHubEvent) {
      const p = wh.messageHandlers.uiHubEvent.postMessage(payload)
      if (p && typeof p.catch === "function") p.catch(() => {})
    }
  } catch (e) {}
}

// ─── 1. Sonner 消息提示 ─────────────────────────────────────────────
function showToast(opts: any, kind?: string) {
  if (typeof opts === "string") {
    const k = kind || "default"
    if (k === "success") sonnerToast.success(opts)
    else if (k === "error") sonnerToast.error(opts)
    else if (k === "warning") sonnerToast.warning(opts)
    else if (k === "info") sonnerToast.info(opts)
    else sonnerToast(opts)
    return
  }
  const msg = String(opts?.message || opts?.title || "")
  const k = opts?.kind || opts?.type || "default"
  const o = { description: opts?.description, duration: opts?.duration ?? 2600, action: opts?.action }
  if (k === "success") sonnerToast.success(msg, o)
  else if (k === "error") sonnerToast.error(msg, o)
  else if (k === "warning") sonnerToast.warning(msg, o)
  else if (k === "info") sonnerToast.info(msg, o)
  else if (k === "loading") sonnerToast.loading(msg, o)
  else sonnerToast(msg, o)
}

// ─── 2. cmdk 搜索/命令面板 ──────────────────────────────────────────
function CommandPaletteView(props: any) {
  const slot = props._slot
  const [open, setOpen] = useState(props.open !== false)
  const [value, setValue] = useState("")
  useEffect(() => { setOpen(props.open !== false) }, [props.open])
  const items: any[] = Array.isArray(props.items) ? props.items : []
  const groups: Record<string, any[]> = {}
  for (const it of items) {
    const g = it.group || props.groupLabel || "功能"
    if (!groups[g]) groups[g] = []
    groups[g].push(it)
  }
  const close = () => {
    setOpen(false)
    emit(slot, "commandClose", {})
  }
  if (!props.inline && !open) return null
  const body = (
    <Command className="uic-cmdk" label={props.title || "命令面板"} shouldFilter={props.shouldFilter !== false}>
      <div className="uic-cmdk-head">
        <span className="uic-cmdk-icon">⌘</span>
        <Command.Input
          className="uic-cmdk-input"
          value={value}
          onValueChange={setValue}
          placeholder={props.placeholder || "搜索功能、应用或指令…"}
          autoFocus
        />
        {!props.inline ? (
          <button type="button" className="uic-mini-btn" onClick={close}>取消</button>
        ) : null}
      </div>
      <Command.List className="uic-cmdk-list">
        <Command.Empty className="uic-cmdk-empty">{props.emptyText || "没有找到匹配项"}</Command.Empty>
        {Object.keys(groups).map(g => (
          <Command.Group className="uic-cmdk-group" heading={g} key={g}>
            {groups[g].map(it => (
              <Command.Item
                className="uic-cmdk-item"
                key={String(it.id)}
                value={String(it.value || `${it.label} ${(it.keywords || []).join(" ")}`)}
                onSelect={() => {
                  emit(slot, "commandSelect", { id: it.id, item: it })
                  if (props.closeOnSelect !== false && !props.inline) setOpen(false)
                }}
              >
                {it.image ? <img className="uic-cmdk-item-img" src={it.image} alt="" loading="lazy" /> : <span className="uic-cmdk-item-icon">{it.icon || "›"}</span>}
                <span className="uic-cmdk-item-text">
                  <span className="uic-cmdk-item-label">{it.label}</span>
                  {it.subtitle ? <span className="uic-cmdk-item-sub">{it.subtitle}</span> : null}
                </span>
                {it.trailing ? <span className="uic-cmdk-item-trailing">{it.trailing}</span> : null}
                {it.shortcut ? <kbd className="uic-kbd">{it.shortcut}</kbd> : null}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
    </Command>
  )
  if (props.inline) return <div className="uic-card uic-cmdk-inline-wrap">{body}</div>
  return (
    <div className="uic-modal-mask" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className="uic-modal-sheet">{body}</div>
    </div>
  )
}

// ─── 3. Input OTP 分段输入 ──────────────────────────────────────────
function OtpInputView(props: any) {
  const slot = props._slot
  const [val, setVal] = useState(String(props.value || ""))
  useEffect(() => { setVal(String(props.value || "")) }, [props.value])
  const length = Math.max(1, Math.min(16, Number(props.length || 6)))
  const pattern = props.alphanumeric
    ? REGEXP_ONLY_DIGITS_AND_CHARS
    : (props.digitsOnly === false ? undefined : REGEXP_ONLY_DIGITS)
  return (
    <div className="uic-otp-wrap">
      {props.label ? <div className="uic-label">{props.label}</div> : null}
      <OTPInput
        maxLength={length}
        value={val}
        onChange={v => { setVal(v); emit(slot, "otpChange", { value: v }) }}
        onComplete={v => emit(slot, "otpComplete", { value: v })}
        pattern={pattern}
        inputMode={props.digitsOnly === false ? "text" : "numeric"}
        autoFocus={!!props.autoFocus}
        containerClassName="uic-otp-container"
        className="uic-otp-native"
        render={({ slots }) => (
          <div className="uic-otp-slots">
            {slots.map((s: any, i: number) => (
              <div
                key={i}
                className={"uic-otp-slot" + (s.isActive ? " is-active" : "") + (s.char ? " is-filled" : "")}
              >
                {s.char || <span className="uic-otp-ph">{s.placeholder || props.placeholder || "·"}</span>}
              </div>
            ))}
          </div>
        )}
      />
      {props.hint ? <div className="uic-hint">{props.hint}</div> : null}
    </div>
  )
}

// ─── 4. NumberFlow 数字滚动 ─────────────────────────────────────────
function NumberStatView(props: any) {
  const items: any[] = Array.isArray(props.items)
    ? props.items
    : [{ label: props.label || "", value: Number(props.value || 0), prefix: props.prefix, suffix: props.suffix, currency: props.currency, decimals: props.decimals, trend: props.trend }]
  return (
    <div className={"uic-stat-grid uic-stat-count-" + Math.min(4, Math.max(1, items.length))}>
      {items.map((it, i) => {
        const fmt: any = {}
        if (it.currency || props.currency) {
          fmt.style = "currency"
          fmt.currency = it.currency || props.currency
        } else if (it.compact) {
          fmt.notation = "compact"
        }
        const dec = it.decimals ?? props.decimals
        if (dec !== undefined && dec !== null) {
          fmt.minimumFractionDigits = Number(dec)
          fmt.maximumFractionDigits = Number(dec)
        }
        return (
          <div className="uic-stat-card" key={i}>
            {it.label ? <div className="uic-stat-label">{it.label}</div> : null}
            <div className="uic-stat-value" style={it.color ? { color: it.color } : undefined}>
              <NumberFlow
                value={Number(it.value || 0)}
                format={Object.keys(fmt).length ? fmt : undefined}
                prefix={it.prefix || props.prefix || ""}
                suffix={it.suffix || props.suffix || ""}
                trend={it.trend}
                transformTiming={{ duration: 500, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}
                spinTiming={{ duration: 600, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}
              />
            </div>
            {it.caption ? <div className="uic-stat-caption">{it.caption}</div> : null}
          </div>
        )
      })}
    </div>
  )
}

// ─── 5. Embla 轮播 ─────────────────────────────────────────────────
function CarouselView(props: any) {
  const slot = props._slot
  const opts = { loop: props.loop !== false, align: (props.align || "start") as any }
  const [viewportRef, emblaApi] = useEmblaCarousel(opts)
  const [selected, setSelected] = useState(0)
  const [snaps, setSnaps] = useState<number[]>([])
  const slides: any[] = Array.isArray(props.slides) ? props.slides : []
  useEffect(() => {
    if (!emblaApi) return
    const onSelect = () => {
      const idx = emblaApi.selectedScrollSnap()
      setSelected(idx)
      emit(slot, "slideChange", { index: idx, slide: slides[idx] || null })
    }
    setSnaps(emblaApi.scrollSnapList())
    onSelect()
    emblaApi.on("select", onSelect)
    emblaApi.on("reInit", onSelect)
    return () => { emblaApi.off("select", onSelect); emblaApi.off("reInit", onSelect) }
  }, [emblaApi, slides.length])
  return (
    <div className="uic-carousel-wrap">
      {props.title ? (
        <div className="uic-row-between uic-mb8">
          <span className="uic-section-title">{props.title}</span>
          <div className="uic-carousel-btns">
            <button type="button" className="uic-round-btn" onClick={() => emblaApi?.scrollPrev()} aria-label="上一张">‹</button>
            <button type="button" className="uic-round-btn" onClick={() => emblaApi?.scrollNext()} aria-label="下一张">›</button>
          </div>
        </div>
      ) : null}
      <div className="uic-embla-viewport" ref={viewportRef}>
        <div className="uic-embla-container" style={props.gap ? { gap: `${props.gap}px` } : undefined}>
          {slides.map((s, i) => (
            <div
              className={"uic-embla-slide" + (i === selected ? " is-selected" : "")}
              key={String(s.id ?? i)}
              style={{ flex: `0 0 ${props.basis || "80%"}` }}
              onClick={() => emit(slot, "slideClick", { index: i, slide: s })}
            >
              <div className="uic-slide-card" style={s.accent ? { background: s.accent } : undefined}>
                {s.image ? <img className="uic-slide-img" src={s.image} alt="" loading="lazy" /> : (
                  <div className="uic-slide-symbol">{s.icon || s.flag || "✨"}</div>
                )}
                <div className="uic-slide-body">
                  {s.badge ? <span className="uic-badge">{s.badge}</span> : null}
                  <div className="uic-slide-title">{s.title}</div>
                  {s.subtitle ? <div className="uic-slide-sub">{s.subtitle}</div> : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="uic-dots">
        {(snaps.length ? snaps : slides).map((_, i) => (
          <button
            type="button"
            key={i}
            className={"uic-dot" + (i === selected ? " is-on" : "")}
            onClick={() => emblaApi?.scrollTo(i)}
            aria-label={`第${i + 1}张`}
          />
        ))}
      </div>
    </div>
  )
}

// ─── 6. dnd-kit 拖拽排序 ────────────────────────────────────────────
function SortableRow({ item, slot }: { item: any; slot: string }) {
  const { attributes, listeners: dndListeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: String(item.id) })
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.72 : 1,
    zIndex: isDragging ? 10 : undefined,
    position: "relative",
  }
  return (
    <div ref={setNodeRef} style={style} className={"uic-sort-row" + (isDragging ? " is-dragging" : "")}>
      <span className="uic-drag-handle" {...attributes} {...dndListeners} onClick={e => e.stopPropagation()}>⠿</span>
      {item.leading || item.icon ? <span className="uic-sort-leading">{item.leading || item.icon}</span> : null}
      <div className="uic-sort-text" onClick={() => emit(slot, "sortItemClick", { id: item.id, item })}>
        <div className="uic-sort-title">{item.title || item.label}</div>
        {item.subtitle ? <div className="uic-sort-sub">{item.subtitle}</div> : null}
      </div>
      {item.trailing !== undefined ? <span className="uic-sort-trailing">{item.trailing}</span> : null}
    </div>
  )
}
function SortableListView(props: any) {
  const slot = props._slot
  const incoming: any[] = Array.isArray(props.items) ? props.items : []
  const [items, setItems] = useState<any[]>(incoming)
  const sig = incoming.map(x => String(x.id)).join("|")
  useEffect(() => { setItems(incoming) }, [sig])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const onDragEnd = (e: any) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex(x => String(x.id) === String(active.id))
    const newIndex = items.findIndex(x => String(x.id) === String(over.id))
    if (oldIndex < 0 || newIndex < 0) return
    const next = arrayMove(items, oldIndex, newIndex)
    setItems(next)
    emit(slot, "sortChange", { ids: next.map(x => String(x.id)), items: next })
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map(x => String(x.id))} strategy={verticalListSortingStrategy}>
        <div className="uic-sort-list">
          {items.map(it => <SortableRow key={String(it.id)} item={it} slot={slot} />)}
        </div>
      </SortableContext>
    </DndContext>
  )
}

// ─── 7. DayPicker 日历 ──────────────────────────────────────────────
function parseLocalDate(s: any): Date | undefined {
  if (!s) return undefined
  if (s instanceof Date) return s
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return undefined
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}
function fmtLocalDate(d?: Date): string {
  if (!d) return ""
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}
function CalendarView(props: any) {
  const slot = props._slot
  const [selected, setSelected] = useState<Date | undefined>(() => parseLocalDate(props.selected) || new Date())
  useEffect(() => {
    const d = parseLocalDate(props.selected)
    if (d) setSelected(d)
  }, [props.selected])
  return (
    <div className="uic-calendar-card">
      {props.title ? <div className="uic-label uic-mb8">{props.title}</div> : null}
      <DayPicker
        mode="single"
        selected={selected}
        onSelect={(d) => {
          if (!d) return
          setSelected(d)
          emit(slot, "dateSelect", { date: fmtLocalDate(d), timestamp: d.getTime() })
        }}
        locale={zhCN}
        defaultMonth={selected}
        captionLayout={props.captionLayout || "label"}
        showOutsideDays={props.showOutsideDays !== false}
        weekStartsOn={1}
      />
    </div>
  )
}

// ─── 8. React Dropzone 文件拖拽/选取 ────────────────────────────────
function DropzoneView(props: any) {
  const slot = props._slot
  const [files, setFiles] = useState<any[]>([])
  const accept = useMemo(() => {
    const raw = props.accept
    if (!raw || raw === "*") return undefined
    if (Array.isArray(raw)) {
      const out: Record<string, string[]> = {}
      for (const item of raw) {
        const s = String(item)
        if (s.startsWith(".")) {
          const mime = s === ".json" ? "application/json" : "text/plain"
          out[mime] = out[mime] || []
          if (!out[mime].includes(s)) out[mime].push(s)
        } else out[s] = []
      }
      return out
    }
    return { [String(raw)]: [] }
  }, [JSON.stringify(props.accept)])

  const onDrop = useCallback(async (accepted: File[]) => {
    const maxBytes = Number(props.maxReadMB || 2) * 1024 * 1024
    const payload: any[] = []
    const summary: any[] = []
    for (const f of accepted) {
      const meta = { name: f.name, size: f.size, type: f.type || "application/octet-stream", lastModified: f.lastModified }
      summary.push(meta)
      try {
        if (f.size <= maxBytes) {
          const isText = (f.type && f.type.startsWith("text/")) || /\.(txt|csv|json|md|log|tsv)$/i.test(f.name)
          if (isText || props.readAsText) {
            payload.push({ ...meta, text: await f.text() })
          } else {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader()
              r.onload = () => resolve(String(r.result || ""))
              r.onerror = () => reject(new Error("read failed"))
              r.readAsDataURL(f)
            })
            payload.push({ ...meta, dataUrl })
          }
        } else {
          payload.push({ ...meta, skipped: true })
        }
      } catch (e) {
        payload.push({ ...meta, error: String(e) })
      }
    }
    setFiles(payload)
    emit(slot, "filesDrop", { files: payload })
  }, [slot, props.maxReadMB, props.readAsText])

  const { getRootProps, getInputProps, isDragActive, open, isDragReject } = useDropzone({
    onDrop,
    accept,
    multiple: props.multiple !== false,
    maxFiles: Number(props.maxFiles || 10),
    maxSize: Number(props.maxSizeMB || 20) * 1024 * 1024,
    noClick: !!props.noClick,
    noKeyboard: false,
  })
  return (
    <div>
      <div
        {...getRootProps()}
        className={"uic-dropzone" + (isDragActive ? " is-active" : "") + (isDragReject ? " is-reject" : "")}
      >
        <input {...getInputProps()} />
        <div className="uic-drop-icon">{props.icon || "⇪"}</div>
        <div className="uic-drop-title">
          {isDragActive ? (props.activeLabel || "松开以导入文件") : (props.label || "拖入文件，或点这里选择")}
        </div>
        {props.hint ? <div className="uic-drop-hint">{props.hint}</div> : null}
        {props.showButton !== false ? (
          <button type="button" className="uic-primary-btn uic-mt10" onClick={e => { e.stopPropagation(); open() }}>
            {props.buttonLabel || "选择文件"}
          </button>
        ) : null}
      </div>
      {props.showFileList !== false && files.length > 0 ? (
        <div className="uic-file-list">
          {files.map((f, i) => (
            <div className="uic-file-row" key={i}>
              <span className="uic-file-name">{f.name}</span>
              <span className="uic-file-size">{f.skipped ? "过大未读" : `${(f.size / 1024).toFixed(1)} KB`}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

// ─── 9. TanStack Table 数据表格 ─────────────────────────────────────
function renderCellByFormat(val: any, col: any, row: any) {
  if (val === undefined || val === null || val === "") return <span className="uic-muted">—</span>
  if (col.format === "badge") {
    const tone = val === true ? "green" : (col.tone || "blue")
    return <span className={`uic-tag uic-tag-${tone}`}>{String(val)}</span>
  }
  if (col.format === "price") {
    return <span className="uic-price-cell">{row[col.currencyKey || "currencySymbol"] || col.prefix || ""}{val}</span>
  }
  return String(val)
}
function DataTableView(props: any) {
  const slot = props._slot
  const colsDesc: any[] = Array.isArray(props.columns) ? props.columns : []
  const data: any[] = Array.isArray(props.data) ? props.data : []
  const [sorting, setSorting] = useState<any[]>(props.initialSorting || [])
  const [globalFilter, setGlobalFilter] = useState(String(props.filter || ""))
  useEffect(() => { if (props.filter !== undefined) setGlobalFilter(String(props.filter)) }, [props.filter])
  const columns = useMemo(() => colsDesc.map(c => ({
    accessorKey: String(c.key),
    header: String(c.title || c.key),
    enableSorting: c.sortable !== false,
    sortDescFirst: false,
    cell: (info: any) => renderCellByFormat(info.getValue(), c, info.row.original),
    meta: c,
  })), [JSON.stringify(colsDesc)])
  const table = useLegacyTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting as any,
    onGlobalFilterChange: setGlobalFilter as any,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    globalFilterFn: "includesString",
  } as any)
  const rows = table.getRowModel().rows
  return (
    <div className="uic-table-wrap">
      {props.showFilter !== false ? (
        <div className="uic-table-toolbar">
          <input
            className="uic-input"
            value={globalFilter}
            onChange={e => setGlobalFilter(e.target.value)}
            placeholder={props.filterPlaceholder || "筛选表格内容…"}
          />
          {props.title ? <span className="uic-muted uic-table-count">{rows.length} 条</span> : null}
        </div>
      ) : null}
      <div className="uic-table-scroll">
        <table className="uic-table">
          <thead>
            {table.getHeaderGroups().map(hg => (
              <tr key={hg.id}>
                {hg.headers.map(h => {
                  const colMeta = colsDesc[h.column.getIndex()] || {}
                  const sorted = h.column.getIsSorted()
                  return (
                    <th
                      key={h.id}
                      style={{ textAlign: colMeta.align || "left", width: colMeta.width }}
                      className={colMeta.sortable !== false ? "is-sortable" : ""}
                      onClick={colMeta.sortable !== false ? h.column.getToggleSortingHandler() : undefined}
                    >
                      <span>{flexRender(h.column.columnDef.header, h.getContext())}</span>
                      {sorted === "asc" ? <span className="uic-sort-ind"> ↑</span> : sorted === "desc" ? <span className="uic-sort-ind"> ↓</span> : null}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={Math.max(1, colsDesc.length)} className="uic-empty-cell">{props.emptyText || "暂无数据"}</td></tr>
            ) : rows.map(r => (
              <tr key={r.id} onClick={() => emit(slot, "rowClick", { rowId: r.id, row: r.original, values: r.original })}>
                {r.getVisibleCells().map(cell => {
                  const colMeta = colsDesc[cell.column.getIndex()] || {}
                  return (
                    <td key={cell.id} style={{ textAlign: colMeta.align || "left" }}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── 10. Floating UI 气泡提示与浮层 ─────────────────────────────────
function PopoverView(props: any) {
  const slot = props._slot
  const [open, setOpen] = useState(!!props.defaultOpen)
  useEffect(() => { if (props.open !== undefined) setOpen(!!props.open) }, [props.open])
  const placement = props.placement || "bottom-start"
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: placement as any,
    whileElementsMounted: autoUpdate,
    middleware: [offset(Number(props.offset || 8)), flip({ padding: 10 }), shift({ padding: 10 })],
  })
  const click = useClick(context, { enabled: props.trigger !== "hover" })
  const hover = useHover(context, { enabled: props.trigger === "hover", delay: { open: 120, close: 80 } })
  const dismiss = useDismiss(context)
  const role = useRole(context, { role: "dialog" })
  const { getReferenceProps, getFloatingProps } = useInteractions([click, hover, dismiss, role])
  return (
    <span className="uic-popover-anchor">
      <button
        ref={refs.setReference}
        type="button"
        className={props.buttonClassName || "uic-secondary-btn"}
        {...getReferenceProps({ onClick: (e: any) => { if (props.onTrigger) emit(slot, "popoverTrigger", {}); (e as any)._uic = true } })}
      >
        {props.triggerLabel || props.label || "查看说明"} {open ? "⌃" : "⌄"}
      </button>
      {open ? (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={{ ...floatingStyles, zIndex: 9999 }}
            className="uic-popover-card"
            {...getFloatingProps()}
          >
            {props.title ? <div className="uic-pop-title">{props.title}</div> : null}
            {props.content ? <div className="uic-pop-body">{props.content}</div> : null}
            {Array.isArray(props.items) && props.items.length ? (
              <div className="uic-pop-menu">
                {props.items.map((it: any, i: number) => (
                  <button
                    type="button"
                    className="uic-pop-item"
                    key={i}
                    onClick={() => {
                      emit(slot, "popoverAction", { action: it.action ?? it.id ?? i, label: it.label, item: it })
                      if (it.keepOpen !== true) setOpen(false)
                    }}
                  >
                    {it.icon ? <span className="uic-pop-item-icon">{it.icon}</span> : null}
                    <span>{it.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </FloatingPortal>
      ) : null}
    </span>
  )
}

const CATALOG: Record<string, React.ComponentType<any>> = {
  toast: NumberStatView, // toast 走命令式 UICenter.toast / toast 展示卡
  commandPalette: CommandPaletteView,
  otpInput: OtpInputView,
  numberFlow: NumberStatView,
  carousel: CarouselView,
  sortableList: SortableListView,
  calendar: CalendarView,
  dropzone: DropzoneView,
  dataTable: DataTableView,
  popover: PopoverView,
}

type SlotEntry = { el: HTMLElement; root: any; props: any; name: string }
const slots: Record<string, SlotEntry> = {}
let slotSeq = 1

function getSlotContainer(slotId: string, parentId?: string): HTMLElement {
  const direct = document.getElementById(slotId)
  if (direct) return direct
  let host = document.getElementById("uic-root")
  if (!host) {
    host = document.createElement("div")
    host.id = "uic-root"
    document.body.appendChild(host)
  }
  if (parentId) host = document.getElementById(parentId) || host
  const domId = "uic-slot-" + slotId.replace(/[^a-zA-Z0-9_-]/g, "_")
  let el = document.getElementById(domId) as HTMLElement | null
  if (!el) {
    el = document.createElement("div")
    el.id = domId
    el.className = "uic-slot"
    host.appendChild(el)
  }
  return el
}

function mountComponent(name: string, props: any = {}, target?: string): { slotId: string } {
  const Comp = CATALOG[name]
  if (!Comp) throw new Error("UICenter: unknown component " + name)
  let slotId = target || ""
  if (!slotId) {
    // 复用已有同名单例（toast 除外），无则新建
    slotId = name === "commandPalette" || name === "toast" ? name + "-" + (slotSeq++) : name + "-" + (slotSeq++)
  }
  const el = getSlotContainer(slotId)
  if (!slots[slotId]) {
    const root = createRoot(el)
    slots[slotId] = { el, root, props: {}, name }
  }
  slots[slotId].props = { ...slots[slotId].props, ...props }
  slots[slotId].root.render(React.createElement(Comp, { ...slots[slotId].props, _slot: slotId }))
  return { slotId }
}

function updateSlot(slotId: string, nextProps: any = {}) {
  const s = slots[slotId]
  if (!s) return false
  return mountComponent(s.name, nextProps, slotId) as unknown as boolean
}

function unmountSlot(slotId: string) {
  const s = slots[slotId]
  if (!s) return false
  try { s.root.unmount() } catch (e) {}
  try { s.el.remove() } catch (e) {}
  delete slots[slotId]
  return true
}

// 全局 Sonner Toaster（无论哪个页面，toast 永远可用）
function mountGlobalToaster() {
  if (document.getElementById("uic-global-toaster")) return
  const host = document.createElement("div")
  host.id = "uic-global-toaster"
  document.body.appendChild(host)
  const root = createRoot(host)
  root.render(
    React.createElement(Toaster, {
      position: "top-center",
      richColors: true,
      closeButton: true,
      toastOptions: { style: { fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif" } },
    })
  )
}

const UICenter = {
  version: MANIFEST.buildId || "1.0.0",
  apiVersion: 1,
  React,
  ReactDOM: { createRoot },
  createRoot,
  jsxRuntime,
  libs: {
    sonner: sonnerNs,
    cmdk: cmdkNs,
    inputOtp: inputOtpNs,
    numberFlow: numberFlowNs,
    embla: emblaNs,
    dndCore: dndCoreNs,
    dndSortable: dndSortableNs,
    dndUtilities: dndUtilitiesNs,
    dayPicker: dayPickerNs,
    dropzone: dropzoneNs,
    tanstack: tanstackNs,
    floatingUi: floatingUiNs,
  },
  catalog: Object.keys(CATALOG).filter(k => k !== "toast"),
  mount: mountComponent,
  update: updateSlot,
  unmount: unmountSlot,
  toast: showToast,
  onEvent(fn: Listener) { listeners.add(fn); return () => listeners.delete(fn) },
  offEvent(fn: Listener) { listeners.delete(fn) },
  renderComponent: (Comp: React.ComponentType<any>, props: any, containerId = "app") => {
    let el = document.getElementById(containerId)
    if (!el) {
      el = document.createElement("div")
      el.id = containerId
      document.body.appendChild(el)
    }
    const key = "__uic_root_" + containerId
    const w = window as any
    if (!w[key]) w[key] = createRoot(el)
    w[key].render(React.createElement(Comp, props))
  },
  // Floating UI 原生能力：直接给页面里任意已有 DOM 元素挂气泡提示（返回销毁函数）
  attachTooltip(opts: { target: string; content: string; placement?: string; background?: string }) {
    const target = document.querySelector(opts.target) as HTMLElement | null
    if (!target) return () => {}
    const bubble = document.createElement("div")
    bubble.className = "uic-popover-card uic-tooltip-bubble"
    if (opts.background) bubble.style.background = opts.background
    bubble.textContent = opts.content
    bubble.style.position = "absolute"
    bubble.style.left = "0"
    bubble.style.top = "0"
    bubble.style.zIndex = "9998"
    document.body.appendChild(bubble)
    let raf = 0
    const place = () => {
      const r = target.getBoundingClientRect()
      const b = bubble.getBoundingClientRect()
      let top = r.bottom + 8
      let left = r.left + r.width / 2 - b.width / 2
      if (opts.placement === "top") top = r.top - b.height - 8
      left = Math.max(8, Math.min(window.innerWidth - b.width - 8, left))
      bubble.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    }
    const tick = () => { place(); raf = requestAnimationFrame(tick) }
    place()
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); bubble.remove() }
  },
}

;(window as any).UICenter = UICenter
;(window as any).__UICenterReady = true
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountGlobalToaster, { once: true })
} else {
  mountGlobalToaster()
}
