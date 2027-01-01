/** 효과판을 그릴 수 있는 기기인가 */
export const canFx = () => { try { return Boolean(document.createElement('canvas').getContext('webgl2')) } catch { return false } }
