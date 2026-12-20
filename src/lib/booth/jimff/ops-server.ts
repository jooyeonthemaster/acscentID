// 서버 전용 — 관리자 명령 몸통을 두는 곳(비공개 버킷 device-config · 서비스 키로만)
export const OPS_BUCKET = 'device-config'
export const OPS_CMD_DIR = 'jimff-ops/cmd'
/** 이보다 오래된 명령은 기기가 받지 않는다 */
export const OPS_CMD_TTL_MS = 120_000
export const opsCmdPath = (id: string) => `${OPS_CMD_DIR}/${id}.json`
