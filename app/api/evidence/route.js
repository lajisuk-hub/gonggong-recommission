// 증빙서류 PDF 만들기(GET: 미리보기) · 메일로 보내기(POST)
import { createClient } from '@supabase/supabase-js'
import { PDFDocument } from 'pdf-lib'
import nodemailer from 'nodemailer'
import { loadEvidence, updateEvidence } from '@/lib/evidence'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ADMIN_PW = process.env.NEXT_PUBLIC_ADMIN_PW || '1234'
const sb = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

const A4 = [595.28, 841.89]
const M = 24 // 쪽 여백(pt)

async function getBytes(url) {
  const r = await fetch(url, { cache: 'no-store' })
  if (!r.ok) throw new Error('파일을 불러오지 못했어요: ' + url)
  return new Uint8Array(await r.arrayBuffer())
}
const kindOf = (b) =>
  b[0] === 0x25 && b[1] === 0x50 ? 'pdf' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : 'other'

// 그림/PDF 쪽을 A4 한 장 가운데에 비율 그대로 맞춰 넣는다.
function fit(w, h) {
  const s = Math.min((A4[0] - M * 2) / w, (A4[1] - M * 2) / h)
  const W = w * s, H = h * s
  return { x: (A4[0] - W) / 2, y: (A4[1] - H) / 2, width: W, height: H }
}

async function addFile(doc, url, label) {
  const b = await getBytes(url)
  const k = kindOf(b)
  if (k === 'pdf') {
    const src = await PDFDocument.load(b, { ignoreEncryption: true })
    const pages = await doc.embedPdf(src, src.getPageIndices())
    for (const p of pages) doc.addPage(A4).drawPage(p, fit(p.width, p.height))
    return
  }
  if (k !== 'png' && k !== 'jpg') throw new Error(`${label}는 PNG·JPG 그림이나 PDF로 올려 주세요.`)
  const img = k === 'png' ? await doc.embedPng(b) : await doc.embedJpg(b)
  doc.addPage(A4).drawImage(img, fit(img.width, img.height))
}

async function build(id) {
  const client = sb()
  const ev = await loadEvidence(client)
  const o = (ev.orgs || {})[id] || {}
  const { data: row } = await client.from('recom_applications').select('*').eq('id', id).maybeSingle()
  if (!row) throw new Error('신청 내역을 찾지 못했어요.')
  const missing = [!ev.bizRegUrl && '사업자등록증', !ev.bankCopyUrl && '통장사본', !o.invoiceUrl && '전자계산서'].filter(Boolean)
  if (missing.length) throw new Error(missing.join('·') + '를 먼저 올려 주세요.')

  const doc = await PDFDocument.create()
  await addFile(doc, ev.bizRegUrl, '사업자등록증')
  await addFile(doc, ev.bankCopyUrl, '통장사본')
  await addFile(doc, o.invoiceUrl, '전자계산서')
  const org = (o.org || row.name || '').trim()
  const year = new Date(Date.now() + 9 * 3600e3).getUTCFullYear()
  doc.setTitle(`${year} 영유아교육디자인연구소 사업자 증빙서류 ${org}`)
  const fileName = `${year} 영유아교육디자인연구소 사업자 증빙서류 ${org}.pdf`.replace(/[\\/:*?"<>|]/g, '')
  return { bytes: await doc.save(), fileName, org, row, client }
}

const fail = (e, status = 400) => Response.json({ ok: false, error: e.message || String(e) }, { status })

export async function GET(req) {
  const u = new URL(req.url)
  if (u.searchParams.get('k') !== ADMIN_PW) return fail(new Error('비밀번호가 맞지 않아요.'), 401)
  try {
    const { bytes, fileName } = await build(u.searchParams.get('id'))
    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) { return fail(e) }
}

export async function POST(req) {
  const { id, k, to: toOverride } = await req.json().catch(() => ({}))
  if (k !== ADMIN_PW) return fail(new Error('비밀번호가 맞지 않아요.'), 401)
  const user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD
  if (!user || !pass) return fail(new Error('메일 보내기 설정(지메일 앱 비밀번호)이 아직 안 되어 있어요. 「PDF 보기」로 받아 직접 보내 주세요.'), 503)
  try {
    const { bytes, fileName, org, row, client } = await build(id)
    const to = (toOverride || row.einvoice_email || '').trim()
    if (!/^\S+@\S+\.\S+$/.test(to)) throw new Error('받는 메일 주소가 올바르지 않아요.')
    const transport = nodemailer.createTransport({ service: 'gmail', auth: { user, pass: pass.replace(/\s/g, '') } })
    const who = org ? `${org} 담당자님` : '담당자님'
    await transport.sendMail({
      from: { name: '영유아교육디자인연구소', address: user },
      to,
      subject: `[영유아교육디자인연구소] 국공립 신규위탁 교육 증빙서류 (${org || row.name})`,
      text:
`안녕하세요, ${who}.
영유아교육디자인연구소입니다.

국공립 신규위탁 교육비 관련 증빙서류를 첨부해 드립니다.
 1) 사업자등록증
 2) 통장사본
 3) 전자계산서

전자계산서는 국세청 홈택스에서 발급되어 홈택스 메일로도 따로 전달됩니다.
교육에 함께해 주셔서 감사합니다.

영유아교육디자인연구소 드림`,
      attachments: [{ filename: fileName, content: Buffer.from(bytes), contentType: 'application/pdf' }],
    })
    const sentAt = new Date().toISOString()
    await updateEvidence((ev) => { ev.orgs[id] = { ...(ev.orgs[id] || {}), sentAt, sentTo: to }; return ev }, client)
    return Response.json({ ok: true, sentAt, to })
  } catch (e) { return fail(e, 500) }
}
