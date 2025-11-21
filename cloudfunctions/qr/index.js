const cloud = require('wx-server-sdk')
const QRCode = require('qrcode')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event) => {
  const { reservationId, text, width = 280 } = event || {}

  const content =
    (typeof text === 'string' && text.trim().length > 0 ? text.trim() : '') ||
    (reservationId ? JSON.stringify({ reservationId }) : '')

  if (!content) {
    return { success: false, error: '缺少二维码内容' }
  }

  try {
    const buffer = await QRCode.toBuffer(content, {
      type: 'png',
      errorCorrectionLevel: 'H',
      width
    })

    const fileName = reservationId ? reservationId : 'custom'
    const uploadRes = await cloud.uploadFile({
      cloudPath: `qr/${fileName}-${Date.now()}.png`,
      fileContent: buffer
    })
    const temp = await cloud.getTempFileURL({ fileList: [uploadRes.fileID] })
    const tempURL = temp.fileList?.[0]?.tempFileURL || ''

    return {
      success: true,
      data: {
        fileId: uploadRes.fileID,
        tempFileURL: tempURL
      }
    }
  } catch (error) {
    console.error('qr code generation error', error)
    return { success: false, error: error.message || '生成二维码失败' }
  }
}

