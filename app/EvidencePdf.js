'use client'

// 기관결제 증빙서류 PDF: ① 사업자등록증 ② 통장사본 ③ 거래명세서(이체 영수증)
// 신청 완료 화면에서 브라우저가 직접 만들고, 보관함에 올린 뒤 원장님께 카톡으로 알린다.
import { useEffect, useRef, useState } from 'react'
import { uploadFile } from '@/lib/supabase'
import { loadEvidence, updateEvidence } from '@/lib/evidence'

export const SUPPLIER = {
  name: '영유아교육디자인연구소',
  bizNo: '742-10-01612',
  ceo: '라지숙',
  address: '서울특별시 강서구 등촌로 163, 122동 702호',
}
export const DEFAULT_ITEM = '국공립 신규위탁 교육'
export const DEFAULT_AMOUNT = 410000

const kst = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3)
const ymdKr = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일` }
const todayYmd = () => kst().toISOString().slice(0, 10)

export function Statement({ info, refEl }) {
  const amt = Number(info.amount || 0)
  return (
    <div ref={refEl} className="stmt">
      <div className="stmt-head">
        <div className="stmt-title">거 래 명 세 서</div>
        <div className="stmt-meta">
          <span><b>발행일</b> {ymdKr(info.issueDate)}</span>
          {info.payDate && <span><b>결제일</b> {ymdKr(info.payDate)}{info.payPlanned ? ' (예정)' : ''}</span>}
        </div>
      </div>
      <table className="stmt-info">
        <tbody>
          <tr><td className="role" rowSpan={2}>공급자</td><td className="lb">상호</td><td>{SUPPLIER.name}</td><td className="lb">사업자번호</td><td>{SUPPLIER.bizNo}</td></tr>
          <tr><td className="lb">주소</td><td>{SUPPLIER.address}</td><td className="lb">대표자</td><td>{SUPPLIER.ceo}</td></tr>
          <tr className="gap"><td colSpan={5}></td></tr>
          <tr><td className="role gold" rowSpan={2}>공급받는자</td><td className="lb">기관명</td><td>{info.org}</td><td className="lb">대표자</td><td>{info.ceo}</td></tr>
          <tr><td className="lb">주소</td><td>{info.address}</td><td className="lb">고유번호</td><td>{info.bizNo}</td></tr>
        </tbody>
      </table>
      <table className="stmt-items">
        <thead><tr><th style={{ width: 46 }}>No.</th><th>품목 (교육 과정)</th><th style={{ width: 54 }}>수량</th><th style={{ width: 104 }}>단가</th><th style={{ width: 112 }}>금액</th></tr></thead>
        <tbody>
          <tr><td>1</td><td className="l">{info.item}</td><td>1</td><td className="r">{amt.toLocaleString()}</td><td className="r">{amt.toLocaleString()}</td></tr>
        </tbody>
      </table>
      <div className="stmt-total"><span>합계 금액</span><b>₩ {amt.toLocaleString()}</b></div>
      <div className="stmt-pay">결제 방법: 계좌 이체 (기관결제)</div>
      <div className="stmt-foot">
        위와 같이 거래되었음을 확인합니다.<br />
        <span className="org"><b>{SUPPLIER.name}</b><img src="/seal.png" alt="직인" /></span>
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

// 신청 완료 화면용: 자동으로 만들고 저장 단추를 띄운다
export default function EvidencePdf({ appId, form }) {
  const ref = useRef(null)
  const [info, setInfo] = useState(null)
  const [state, setState] = useState('준비 중…')
  const [file, setFile] = useState(null)

  useEffect(() => {
    (async () => {
      const ev = await loadEvidence()
      const payDate = form.paidDate || form.scheduledDate || ''
      setInfo({
        ev,
        org: form.orgName.trim(), ceo: form.orgCeo.trim(), bizNo: form.orgBizNo.trim(), address: form.orgAddress.trim(),
        item: ev.orgItem || DEFAULT_ITEM, amount: ev.orgAmount || DEFAULT_AMOUNT,
        issueDate: todayYmd(), payDate, payPlanned: !form.paidDate && !!form.scheduledDate,
      })
    })()
  }, [form])

  useEffect(() => {
    if (!info || !ref.current) return
    let cancel = false
    ;(async () => {
      try {
        setState('증빙서류 PDF를 만들고 있어요…')
        const html2canvas = (await import('html2canvas')).default
        const { jsPDF } = await import('jspdf')
        await document.fonts?.ready
        const pdf = new jsPDF('p', 'mm', 'a4')
        const { ev } = info
        let first = true
        for (const url of [ev.bizRegUrl, ev.bankCopyUrl].filter(Boolean)) {
          if (!first) pdf.addPage()
          addFitted(pdf, await loadImg(url)); first = false
        }
        const c = await html2canvas(ref.current, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 1280 })
        if (!first) pdf.addPage()
        const w = 190, h = (c.height * w) / c.width
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 12, w, h)
        const year = kst().getUTCFullYear()
        const name = `${year} 영유아교육디자인연구소 사업자 증빙서류 ${info.org}.pdf`.replace(/[\\/:*?"<>|]/g, '')
        pdf.setProperties({ title: name.replace(/\.pdf$/, '') })
        const blob = pdf.output('blob')
        if (cancel) return
        setFile({ url: URL.createObjectURL(blob), name })
        setState('')
        // 원장님 보관용: 보관함에 올리고 카톡 알림 (실패해도 신청자 화면은 그대로)
        if (appId) {
          try {
            const pdfUrl = await uploadFile(new File([blob], `evidence_${appId}.pdf`, { type: 'application/pdf' }), 'evidence/pdf')
            await updateEvidence((d) => { d.orgs[appId] = { ...(d.orgs[appId] || {}), pdfUrl, pdfName: name, amount: info.amount, item: info.item }; return d })
            fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: appId }) }).catch(() => {})
          } catch (e) { console.warn('보관 실패', e) }
        }
      } catch (e) {
        setState('PDF를 만들지 못했어요: ' + e.message)
      }
    })()
    return () => { cancel = true }
  }, [info, appId])

  return (
    <div style={{ textAlign: 'left', marginTop: 18 }}>
      <h2 style={{ fontSize: 17 }}>📄 증빙서류 (거래명세서)</h2>
      <p className="small muted">사업자등록증 · 통장사본 · 거래명세서(이체 영수증)를 PDF 한 파일로 저장하실 수 있어요. 전자계산서는 홈택스에서 발급되어 적어 주신 메일로 따로 갑니다.</p>
      {file ? (
        <a className="btn accent" href={file.url} download={file.name}>📥 증빙서류 PDF 저장하기</a>
      ) : (
        <div className={'notice' + (state.startsWith('PDF를 만들지') ? ' warn' : '')}>{state}</div>
      )}
      {/* PDF로 찍을 거래명세서 (화면 밖에 그려 둠) */}
      {info && <div style={{ position: 'fixed', left: -10000, top: 0 }}><Statement info={info} refEl={ref} /></div>}
    </div>
  )
}
