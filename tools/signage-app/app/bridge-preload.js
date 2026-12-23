// 숨은 창(web/bridge.html)과 main 사이 통로 — 실시간 연결을 크롬과 같은 방식(윈도우 프록시 · 인증서 그대로)으로 (2026-12-23)
'use strict'
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('sgBridge', {
  post: (msg) => ipcRenderer.send('sg-bridge', msg),
  on: (cb) => ipcRenderer.on('sg-bridge', (_e, msg) => cb(msg)),
})
