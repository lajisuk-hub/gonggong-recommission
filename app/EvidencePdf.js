'use client'

// 기관결제 증빙서류 PDF: ① 사업자등록증 ② 통장사본 ③ 거래명세서(이체 영수증)
// 신청자에게 바로 주지 않는다. 원장님이 관리자 화면에서 거래명세서 글자를 눌러 고친 뒤 PDF를 만들어 직접 보낸다.
// 거래명세서는 원장님이 홈택스에서 발급하는 전자계산서 인쇄 모양과 같은 칸·색 (승인번호·국세청 문구·QR은 홈택스 발급 때만 생기므로 넣지 않음)
import { useEffect, useRef, useState } from 'react'
import { uploadFile } from '@/lib/supabase'
import { updateEvidence } from '@/lib/evidence'

export const SUPPLIER = {
  name: '영유아 교육디자인 연구소',
  bizNo: '742-10-01612',
  ceo: '라지숙',
  address: '서울특별시 강서구 등촌로 163, 122동 702호(등촌동, 등촌동 아이파크)',
  bizType: '서비스업',
  bizItem: '강의',
  email: 'lajisuk@nate.com',
}
export const DEFAULT_ITEM = '국공립 신규위탁 교육'
export const DEFAULT_AMOUNT = 410000

const kst = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3)
const todayYmd = () => kst().toISOString().slice(0, 10)
const ymdKr = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일` }
const won = (n) => Number(String(n).replace(/[^\d]/g, '') || 0).toLocaleString()

// 거래명세서의 모든 칸(원장님이 눌러서 고칠 수 있는 글자)의 처음 값
export function defaultFields(row = {}, o = {}, ev = {}) {
  const day = row.paid_date || row.scheduled_date || todayYmd()
  const planned = !row.paid_date && !!row.scheduled_date
  const [, mm, dd] = day.split('-')
  const amt = won(o.amount || ev.orgAmount || DEFAULT_AMOUNT)
  return {
    title: '거래명세서', payLb: '결제일', payVal: ymdKr(day) + (planned ? ' (예정)' : ''),
    sBizNo: SUPPLIER.bizNo, sSub: '', sName: SUPPLIER.name, sCeo: SUPPLIER.ceo, sAddr: SUPPLIER.address,
    sType: SUPPLIER.bizType, sItem: SUPPLIER.bizItem, sEmail: SUPPLIER.email,
    rBizNo: o.bizNo || '', rSub: '', rName: o.org || '', rCeo: o.ceo || '', rAddr: o.address || '',
    rType: '교육서비스', rItem: '어린이집', rEmail: row.einvoice_email || '', rEmail2: '',
    issueDate: todayYmd(), supply: amt, payMethod: '계좌이체', note: '',
    m: String(+mm || ''), d: String(+dd || ''), item: o.item || ev.orgItem || DEFAULT_ITEM, spec: '1', qty: '1',
    price: amt, amount: amt, inote: '',
    total: amt, cash: amt, check: '', bill: '', credit: '', rcpt: '이 금액을 (영수) 함',
    foot1: '위와 같이 거래(계좌이체)되었음을 확인합니다.',
    foot2: '※ 전자계산서는 국세청 홈택스에서 별도로 발급되어 위 이메일로 전송됩니다.',
    footOrg: '영유아교육디자인연구소',
  }
}

// 금액 하나를 바꾸면 같이 바뀌어야 하는 칸들
const AMOUNT_KEYS = ['supply', 'price', 'amount', 'total', 'cash']

// 눌러서 고치는 글자 (다른 곳을 누르면 저장, PDF엔 테두리 안 나옴)
function E({ f, k, onEdit }) {
  const ref = useRef(null)
  const v = f[k] ?? ''
  useEffect(() => { if (ref.current && ref.current.innerText !== v) ref.current.innerText = v }, [v])
  if (!onEdit) return <span>{v}</span>
  return (
    <span
      ref={ref}
      className="editable"
      contentEditable
      suppressContentEditableWarning
      title="눌러서 고칠 수 있어요"
      onBlur={(e) => { const nv = e.currentTarget.innerText.replace(/\n+$/, ''); if (nv !== v) onEdit(k, nv) }}
      onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')) }}
    />
  )
}

export function Statement({ f, onEdit, refEl }) {
  const X = (k) => <E f={f} k={k} onEdit={onEdit} />
  const L = (t) => <td className="lb">{t}</td>
  const cols = <colgroup><col style={{ width: 30 }} /><col style={{ width: 92 }} /><col /><col style={{ width: 70 }} /><col style={{ width: 120 }} /></colgroup>
  return (
    <div ref={refEl} className="tx">
      <div className="box">
        <table className="top"><colgroup><col style={{ width: '51%' }} /><col style={{ width: '12%' }} /><col /></colgroup><tbody>
          <tr><td className="title">{X('title')}</td><td className="hd">{X('payLb')}</td><td className="big">{X('payVal')}</td></tr>
        </tbody></table>
        <div className="parties">
          <table className="sup">{cols}<tbody>
            <tr><td className="side" rowSpan={5}>공<br />급<br />자</td>{L('등록번호')}<td className="big">{X('sBizNo')}</td>{L(<>종사업장<br />번호</>)}<td>{X('sSub')}</td></tr>
            <tr>{L(<>상호<br />(법인명)</>)}<td>{X('sName')}</td>{L('성명')}<td className="name">{X('sCeo')}<img src="/seal.png" alt="" /></td></tr>
            <tr>{L(<>사업장<br />주소</>)}<td colSpan={3}>{X('sAddr')}</td></tr>
            <tr>{L('업태')}<td>{X('sType')}</td>{L('종목')}<td>{X('sItem')}</td></tr>
            <tr>{L('이메일')}<td className="tall" colSpan={3}>{X('sEmail')}</td></tr>
          </tbody></table>
          <table className="rcv">{cols}<tbody>
            <tr><td className="side" rowSpan={6}>공<br />급<br />받<br />는<br />자</td>{L('등록번호')}<td className="big">{X('rBizNo')}</td>{L(<>종사업장<br />번호</>)}<td>{X('rSub')}</td></tr>
            <tr>{L(<>상호<br />(법인명)</>)}<td>{X('rName')}</td>{L('성명')}<td>{X('rCeo')}</td></tr>
            <tr>{L(<>사업장<br />주소</>)}<td colSpan={3}>{X('rAddr')}</td></tr>
            <tr>{L('업태')}<td>{X('rType')}</td>{L('종목')}<td>{X('rItem')}</td></tr>
            <tr><td className="lb half">이메일</td><td className="half" colSpan={3}>{X('rEmail')}</td></tr>
            <tr><td className="lb half">이메일</td><td className="half" colSpan={3}>{X('rEmail2')}</td></tr>
          </tbody></table>
        </div>
        <table className="mid"><colgroup><col style={{ width: '12.5%' }} /><col style={{ width: '18.5%' }} /><col style={{ width: '20%' }} /><col /></colgroup><tbody>
          <tr><td className="hd">작성일자</td><td className="hd">공급가액</td><td className="hd">결제방법</td><td className="hd">비고</td></tr>
          <tr><td className="c">{X('issueDate')}</td><td className="r">{X('supply')}</td><td>{X('payMethod')}</td><td>{X('note')}</td></tr>
        </tbody></table>
        <table className="items" style={{ borderTop: '2px solid #3d4a6b' }}><colgroup><col style={{ width: '3.6%' }} /><col style={{ width: '3.8%' }} /><col style={{ width: '33.5%' }} /><col style={{ width: '10.6%' }} /><col style={{ width: '12.5%' }} /><col style={{ width: '15%' }} /><col style={{ width: '12.5%' }} /><col /></colgroup><tbody>
          <tr>{['월', '일', '품목', '규격', '수량', '단가', '공급가액', '비고'].map((t) => <td key={t} className="hd">{t}</td>)}</tr>
          <tr><td className="c">{X('m')}</td><td className="c">{X('d')}</td><td>{X('item')}</td><td className="c">{X('spec')}</td><td className="r">{X('qty')}</td><td className="r">{X('price')}</td><td className="r">{X('amount')}</td><td>{X('inote')}</td></tr>
          {[0, 1, 2].map((i) => <tr key={i}>{Array.from({ length: 8 }, (_, j) => <td key={j}></td>)}</tr>)}
        </tbody></table>
        <table className="sum" style={{ borderTop: '2px solid #3d4a6b' }}><colgroup><col style={{ width: '17%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col /></colgroup><tbody>
          <tr>{['합계금액', '현금', '수표', '어음', '외상미수금'].map((t) => <td key={t} className="hd">{t}</td>)}<td className="rcpt" rowSpan={2}>{X('rcpt')}</td></tr>
          <tr><td className="r">{X('total')}</td><td className="r">{X('cash')}</td><td className="r">{X('check')}</td><td className="r">{X('bill')}</td><td className="r">{X('credit')}</td></tr>
        </tbody></table>
      </div>
      <div className="foot">
        <div className="note">{X('foot1')}<br />{X('foot2')}</div>
        <div className="org">{X('footOrg')}<img src="/seal.png" alt="직인" /></div>
      </div>
    </div>
  )
}

async function loadImg(src) {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('그림을 불러오지 못했어요')); img.src = src + (src.includes('?') ? '&' : '?') + 'cors=1' })
  return img
}
function addFitted(pdf, img) {
  const W = 210, H = 297, M = 10
  const s = Math.min((W - M * 2) / img.width, (H - M * 2) / img.height)
  const w = img.width * s, h = img.height * s
  pdf.addImage(img, 'JPEG', (W - w) / 2, (H - h) / 2, w, h)
}

// 사업자등록증 · 통장사본 · 거래명세서(stmtEl을 찍음) → PDF
export async function buildEvidencePdf(ev, stmtEl, orgName) {
  const html2canvas = (await import('html2canvas')).default
  const { jsPDF } = await import('jspdf')
  await document.fonts?.ready
  const pdf = new jsPDF('p', 'mm', 'a4')
  let first = true
  for (const url of [ev.bizRegUrl, ev.bankCopyUrl].filter(Boolean)) {
    if (!first) pdf.addPage()
    addFitted(pdf, await loadImg(url)); first = false
  }
  const c = await html2canvas(stmtEl, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 1280 })
  if (!first) pdf.addPage()
  const w = 190, h = (c.height * w) / c.width
  pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 14, w, h)
  const year = kst().getUTCFullYear()
  const name = `${year} 영유아교육디자인연구소 사업자 증빙서류 ${orgName || ''}`.trim().replace(/[\\/:*?"<>|]/g, '') + '.pdf'
  pdf.setProperties({ title: name.replace(/\.pdf$/, '') })
  return { blob: pdf.output('blob'), name }
}

// 관리자: 신청 한 건의 거래명세서를 보고 · 고치고 · PDF로 만드는 창
export function EvidenceEditor({ row, ev, onClose, onChanged }) {
  const o = (ev.orgs || {})[row.id] || {}
  const [f, setF] = useState(() => ({ ...defaultFields(row, o, ev), ...(o.fields || {}) }))
  const [amt, setAmt] = useState(() => f.amount)
  const [msg, setMsg] = useState('')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const shotRef = useRef(null)

  async function save(next) {
    setF(next); setFile(null)
    try {
      await updateEvidence((d) => { d.orgs[row.id] = { ...(d.orgs[row.id] || {}), fields: next }; return d })
      setMsg('✓ 고친 내용을 저장했어요')
    } catch (e) { setMsg('저장 실패: ' + e.message) }
  }
  const onEdit = (k, v) => save({ ...f, [k]: v })
  function applyAmount() {
    const v = won(amt); setAmt(v)
    const next = { ...f }; AMOUNT_KEYS.forEach((k) => { next[k] = v }); save(next)
  }
  function reset() {
    if (!confirm('고친 내용을 지우고 처음 값으로 되돌릴까요?')) return
    const next = defaultFields(row, o, ev); setAmt(next.amount); save(next)
  }
  async function makePdf() {
    setBusy(true); setMsg('PDF를 만들고 있어요…')
    try {
      document.activeElement?.blur?.()
      await new Promise((r) => setTimeout(r, 300))
      const { blob, name } = await buildEvidencePdf(ev, shotRef.current, f.rName)
      setFile({ url: URL.createObjectURL(blob), name })
      const pdfUrl = await uploadFile(new File([blob], `evidence_${row.id}.pdf`, { type: 'application/pdf' }), 'evidence/pdf')
      await updateEvidence((d) => { d.orgs[row.id] = { ...(d.orgs[row.id] || {}), fields: f, org: f.rName, ceo: f.rCeo, bizNo: f.rBizNo, pdfUrl, pdfName: name, pdfAt: new Date().toISOString() }; return d })
      setMsg('✓ PDF가 만들어졌어요. 「PDF 저장하기」를 눌러 받은 뒤 보내 주세요.')
      onChanged?.()
    } catch (e) { setMsg('PDF를 만들지 못했어요: ' + e.message) }
    setBusy(false)
  }

  return (
    <div className="evmodal" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="evbox">
        <div className="evbar">
          <b>{row.name} · {f.rName || '기관'} 거래명세서</b>
          <span className="small muted">글자를 눌러 바로 고치세요. 다른 곳을 누르면 저장돼요.</span>
          <span style={{ flex: 1 }} />
          <button className="btn sm ghost" onClick={onClose}>닫기 ✕</button>
        </div>
        <div className="evtools">
          <label className="small">금액 한 번에 바꾸기
            <input value={amt} onChange={(e) => setAmt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyAmount()} />
          </label>
          <button className="btn sm ghost" onClick={applyAmount}>적용</button>
          {row.business_reg_url && <a className="btn sm ghost" href={row.business_reg_url} target="_blank" rel="noreferrer">고유번호증 보기</a>}
          <button className="btn sm ghost" onClick={reset}>처음 값으로</button>
          <span style={{ flex: 1 }} />
          <button className="btn sm" disabled={busy} onClick={makePdf}>{busy ? '만드는 중…' : '📄 PDF 만들기'}</button>
          {file && <a className="btn sm accent" href={file.url} download={file.name}>📥 PDF 저장하기</a>}
        </div>
        {msg && <div className="small evmsg" style={{ color: msg.includes('못') || msg.includes('실패') ? 'var(--danger)' : 'var(--brand)' }}>{msg}</div>}
        <div className="evpreview"><Statement f={f} onEdit={onEdit} /></div>
        {/* PDF로 찍을 깨끗한 사본 (화면 밖) */}
        <div style={{ position: 'fixed', left: -10000, top: 0 }}><Statement f={f} refEl={shotRef} /></div>
      </div>
    </div>
  )
}
