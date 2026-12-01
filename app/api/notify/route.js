// 기관결제 증빙서류가 만들어지면 원장님 카카오톡(나에게 보내기)으로 알린다.
// 카카오 연결은 교육비 이체 앱(edu-payment)에 이미 있어서 그 앱의 relay 창구를 빌려 쓴다.
import { createClient } from '@supabase/supabase-js'
import { loadEvidence, updateEvidence } from '@/lib/evidence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RELAY = 'https://wmentor-edu-payment.vercel.app/api/kakao/relay'

export async function POST(req) {
  const { id } = await req.json().catch(() => ({}))
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const ev = await loadEvidence(client)
  const o = (ev.orgs || {})[id]
  const { data: row } = await client.from('recom_applications').select('*').eq('id', id).maybeSingle()
  if (!o || !row || !o.pdfUrl) return Response.json({ ok: false, error: '내용을 찾지 못했어요.' }, { status: 404 })
  if (o.notifiedAt) return Response.json({ ok: true, already: true })
  if (!process.env.KAKAO_RELAY_KEY) return Response.json({ ok: false, error: '카카오 알림 설정이 없어요.' }, { status: 503 })

  const text = [
    '[국공립 신규위탁] 기관결제 증빙서류',
    `기관: ${o.org} (대표 ${o.ceo})`,
    o.bizNo && `고유번호: ${o.bizNo}`,
    `신청자: ${row.name} ${row.phone || ''}`,
    `결제일: ${row.paid_date || (row.scheduled_date ? row.scheduled_date + ' 예정' : '-')}`,
    `금액: ${Number(o.amount || 0).toLocaleString()}원`,
    row.einvoice_email && `계산서 메일: ${row.einvoice_email}`,
    `PDF: ${o.pdfUrl}`,
  ].filter(Boolean).join('\n')

  try {
    const r = await fetch(RELAY, { method: 'POST', headers: { 'content-type': 'application/json', 'x-relay-key': process.env.KAKAO_RELAY_KEY }, body: JSON.stringify({ text }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.ok) throw new Error(j.error || '카카오 보내기 실패')
    await updateEvidence((d) => { d.orgs[id] = { ...(d.orgs[id] || {}), notifiedAt: new Date().toISOString(), notifyError: '' }; return d }, client)
    return Response.json({ ok: true })
  } catch (e) {
    await updateEvidence((d) => { d.orgs[id] = { ...(d.orgs[id] || {}), notifyError: e.message }; return d }, client).catch(() => {})
    return Response.json({ ok: false, error: e.message }, { status: 502 })
  }
}
