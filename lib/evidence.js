// 기관결제 증빙서류(사업자등록증 + 통장사본 + 홈택스 전자계산서) 정보
// recom_settings 의 id='evidence' 한 줄에 보관한다.
//   { bizRegUrl, bankCopyUrl, orgs: { <신청id>: { org, invoiceUrl, invoiceName, sentAt, sentTo } } }
// 전체 설정 저장(id='main')과 섞이지 않게 따로 둔다.
import { supabase } from '@/lib/supabase'

export const EVIDENCE_ID = 'evidence'

export async function loadEvidence(client = supabase) {
  if (!client) return {}
  const { data } = await client.from('recom_settings').select('data').eq('id', EVIDENCE_ID).maybeSingle()
  return data?.data || {}
}

// 늘 최신 값을 다시 읽은 뒤 고쳐서 저장한다(다른 칸에서 고친 내용을 덮어쓰지 않게).
export async function updateEvidence(mutate, client = supabase) {
  const cur = await loadEvidence(client)
  const next = mutate({ ...cur, orgs: { ...(cur.orgs || {}) } }) || cur
  const { error } = await client.from('recom_settings').upsert({ id: EVIDENCE_ID, data: next, updated_at: new Date().toISOString() })
  if (error) throw error
  return next
}
