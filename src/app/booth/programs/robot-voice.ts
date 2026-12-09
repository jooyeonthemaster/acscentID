// 로봇이 지금 말하는 중인가 — robot-stage.tsx(useVoice)가 쓰고, 촬영 화면(PhotoFlow CaptureStep)의 자동 촬영이 읽는다.
// 로봇이 안내 · 띠 이야기를 하는 동안에는 자동으로 찍지 않는다(말을 끊지 않게, 2026-12-09). 로봇판이 아니면 늘 false.
export const robotVoice = { talking: false }
