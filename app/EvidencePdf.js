'use client'

// 기관결제 증빙서류 PDF: ① 사업자등록증 ② 통장사본 ③ 거래명세서(이체 영수증)
// 신청 완료 화면에서 브라우저가 직접 만들고, 보관함에 올린 뒤 원장님께 카톡으로 알린다.
import { useEffect, useRef, useState } from 'react'
import { uploadFile } from '@/lib/supabase'
import { loadEvidence, updateEvidence } from '@/lib/evidence'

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
const ymdKr = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일` }
const todayYmd = () => kst().toISOString().slice(0, 10)

// 원장님이 홈택스에서 발급하는 전자계산서 인쇄 모양과 같은 칸·색으로 그린 거래명세서
// (승인번호·국세청 발급 문구·QR은 홈택스 발급 때만 생기므로 넣지 않는다)
export function Statement({ info, refEl }) {
  const amt = Number(info.amount || 0).toLocaleString()
  const day = info.payDate || info.issueDate
  const [, mm, dd] = (day || '--').split('-')
  const L = (t) => <td className="lb">{t}</td>
  return (
    <div ref={refEl} className="tx">
      <div className="box">
        <table className="top"><colgroup><col style={{ width: '51%' }} /><col style={{ width: '12%' }} /><col /></colgroup><tbody>
          <tr><td className="title">거래명세서</td><td className="hd">결제일</td><td className="big">{ymdKr(day)}{info.payPlanned ? ' (예정)' : ''}</td></tr>
        </tbody></table>
        <div className="parties">
          <table className="sup"><colgroup><col style={{ width: 30 }} /><col style={{ width: 92 }} /><col /><col style={{ width: 70 }} /><col style={{ width: 120 }} /></colgroup><tbody>
            <tr><td className="side" rowSpan={5}>공<br />급<br />자</td>{L('등록번호')}<td className="big">{SUPPLIER.bizNo}</td>{L(<>종사업장<br />번호</>)}<td></td></tr>
            <tr>{L(<>상호<br />(법인명)</>)}<td>{SUPPLIER.name}</td>{L('성명')}<td className="name">{SUPPLIER.ceo}<img src="/seal.png" alt="" /></td></tr>
            <tr>{L(<>사업장<br />주소</>)}<td colSpan={3}>{SUPPLIER.address}</td></tr>
            <tr>{L('업태')}<td>{SUPPLIER.bizType}</td>{L('종목')}<td>{SUPPLIER.bizItem}</td></tr>
            <tr>{L('이메일')}<td className="tall" colSpan={3}>{SUPPLIER.email}</td></tr>
          </tbody></table>
          <table className="rcv"><colgroup><col style={{ width: 30 }} /><col style={{ width: 92 }} /><col /><col style={{ width: 70 }} /><col style={{ width: 120 }} /></colgroup><tbody>
            <tr><td className="side" rowSpan={6}>공<br />급<br />받<br />는<br />자</td>{L('등록번호')}<td className="big">{info.bizNo}</td>{L(<>종사업장<br />번호</>)}<td></td></tr>
            <tr>{L(<>상호<br />(법인명)</>)}<td>{info.org}</td>{L('성명')}<td>{info.ceo}</td></tr>
            <tr>{L(<>사업장<br />주소</>)}<td colSpan={3}>{info.address}</td></tr>
            <tr>{L('업태')}<td>교육서비스</td>{L('종목')}<td>어린이집</td></tr>
            <tr><td className="lb half">이메일</td><td className="half" colSpan={3}>{info.email}</td></tr>
            <tr><td className="lb half">이메일</td><td className="half" colSpan={3}></td></tr>
          </tbody></table>
        </div>
        <table className="mid"><colgroup><col style={{ width: '12.5%' }} /><col style={{ width: '18.5%' }} /><col style={{ width: '20%' }} /><col /></colgroup><tbody>
          <tr><td className="hd">작성일자</td><td className="hd">공급가액</td><td className="hd">결제방법</td><td className="hd">비고</td></tr>
          <tr><td className="c">{info.issueDate}</td><td className="r">{amt}</td><td>계좌이체</td><td></td></tr>
        </tbody></table>
        <table className="items" style={{ borderTop: '2px solid #3d4a6b' }}><colgroup><col style={{ width: '3.6%' }} /><col style={{ width: '3.8%' }} /><col style={{ width: '33.5%' }} /><col style={{ width: '10.6%' }} /><col style={{ width: '12.5%' }} /><col style={{ width: '15%' }} /><col style={{ width: '12.5%' }} /><col /></colgroup><tbody>
          <tr>{['월', '일', '품목', '규격', '수량', '단가', '공급가액', '비고'].map((t) => <td key={t} className="hd">{t}</td>)}</tr>
          <tr><td className="c">{+mm || ''}</td><td className="c">{+dd || ''}</td><td>{info.item}</td><td className="c">1</td><td className="r">1</td><td className="r">{amt}</td><td className="r">{amt}</td><td></td></tr>
          {[0, 1, 2].map((i) => <tr key={i}>{Array.from({ length: 8 }, (_, j) => <td key={j}></td>)}</tr>)}
        </tbody></table>
        <table className="sum" style={{ borderTop: '2px solid #3d4a6b' }}><colgroup><col style={{ width: '17%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col style={{ width: '15%' }} /><col /></colgroup><tbody>
          <tr>{['합계금액', '현금', '수표', '어음', '외상미수금'].map((t) => <td key={t} className="hd">{t}</td>)}<td className="rcpt" rowSpan={2}>이 금액을 (영수) 함</td></tr>
          <tr><td className="r">{amt}</td><td className="r">{amt}</td><td></td><td></td><td></td></tr>
        </tbody></table>
      </div>
      <div className="foot">
        <div className="note">위와 같이 거래(계좌이체)되었음을 확인합니다.<br />※ 전자계산서는 국세청 홈택스에서 별도로 발급되어 위 이메일로 전송됩니다.</div>
        <div className="org">{SUPPLIER.name.replace(/ /g, '')}<img src="/seal.png" alt="직인" /></div>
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
        org: form.orgName.trim(), ceo: form.orgCeo.trim(), email: (form.einvoiceEmail || '').trim(), bizNo: form.orgBizNo.trim(), address: form.orgAddress.trim(),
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
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 14, w, h)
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
