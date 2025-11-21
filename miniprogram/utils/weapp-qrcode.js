/* eslint-disable */
/**
 * weapp-qrcode (https://github.com/yingye/weapp-qrcode)
 * Slightly trimmed to fit project needs.
 */

const QR = (function () {
  function QR8bitByte(data) {
    this.mode = QRMode.MODE_8BIT_BYTE
    this.data = data
  }
  QR8bitByte.prototype = {
    getLength: function () {
      return this.data.length
    },
    write: function (buffer) {
      for (let i = 0; i < this.data.length; i++) {
        buffer.put(this.data.charCodeAt(i), 8)
      }
    }
  }

  function QRCode(typeNumber, errorCorrectLevel) {
    this.typeNumber = typeNumber
    this.errorCorrectLevel = errorCorrectLevel
    this.modules = null
    this.moduleCount = 0
    this.dataCache = null
    this.dataList = []
  }

  QRCode.prototype = {
    addData: function (data) {
      const newData = new QR8bitByte(data)
      this.dataList.push(newData)
      this.dataCache = null
    },
    isDark: function (row, col) {
      if (this.modules[row][col] === undefined) {
        throw new Error('module not found')
      }
      return this.modules[row][col]
    },
    getModuleCount: function () {
      return this.moduleCount
    },
    make: function () {
      this.makeImpl(false, this.getBestMaskPattern())
    },
    makeImpl: function (test, maskPattern) {
      this.moduleCount = this.typeNumber * 4 + 17
      this.modules = new Array(this.moduleCount)
      for (let row = 0; row < this.moduleCount; row++) {
        this.modules[row] = new Array(this.moduleCount)
        for (let col = 0; col < this.moduleCount; col++) {
          this.modules[row][col] = null
        }
      }
      this.setupPositionProbePattern(0, 0)
      this.setupPositionProbePattern(this.moduleCount - 7, 0)
      this.setupPositionProbePattern(0, this.moduleCount - 7)
      this.setupPositionAdjustPattern()
      this.setupTimingPattern()
      this.setupTypeInfo(test, maskPattern)
      if (this.typeNumber >= 7) this.setupTypeNumber(test)
      if (this.dataCache == null) this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList)
      this.mapData(this.dataCache, maskPattern)
    },
    setupPositionProbePattern: function (row, col) {
      for (let r = -1; r <= 7; r++) {
        if (row + r <= -1 || this.moduleCount <= row + r) continue
        for (let c = -1; c <= 7; c++) {
          if (col + c <= -1 || this.moduleCount <= col + c) continue
          if (
            (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
            (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
            (2 <= r && r <= 4 && 2 <= c && c <= 4)
          ) {
            this.modules[row + r][col + c] = true
          } else {
            this.modules[row + r][col + c] = false
          }
        }
      }
    },
    getBestMaskPattern: function () {
      let minLostPoint = 0
      let pattern = 0
      for (let i = 0; i < 8; i++) {
        this.makeImpl(true, i)
        const lostPoint = QRUtil.getLostPoint(this)
        if (i === 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint
          pattern = i
        }
      }
      return pattern
    },
    setupTimingPattern: function () {
      for (let r = 8; r < this.moduleCount - 8; r++) {
        if (this.modules[r][6] !== null) continue
        this.modules[r][6] = r % 2 === 0
      }
      for (let c = 8; c < this.moduleCount - 8; c++) {
        if (this.modules[6][c] !== null) continue
        this.modules[6][c] = c % 2 === 0
      }
    },
    setupPositionAdjustPattern: function () {
      const pos = QRUtil.getPatternPosition(this.typeNumber)
      for (let i = 0; i < pos.length; i++) {
        for (let j = 0; j < pos.length; j++) {
          const row = pos[i]
          const col = pos[j]
          if (this.modules[row][col] !== null) continue
          for (let r = -2; r <= 2; r++) {
            for (let c = -2; c <= 2; c++) {
              if (r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0)) {
                this.modules[row + r][col + c] = true
              } else {
                this.modules[row + r][col + c] = false
              }
            }
          }
        }
      }
    },
    setupTypeNumber: function (test) {
      const bits = QRUtil.getBCHTypeNumber(this.typeNumber)
      for (let i = 0; i < 18; i++) {
        this.modules[Math.floor(i / 3)][(i % 3) + this.moduleCount - 8 - 3] = !test && ((bits >> i) & 1) === 1
      }
      for (let i = 0; i < 18; i++) {
        this.modules[(i % 3) + this.moduleCount - 8 - 3][Math.floor(i / 3)] = !test && ((bits >> i) & 1) === 1
      }
    },
    setupTypeInfo: function (test, maskPattern) {
      const data = (QRErrorCorrectLevel.H << 3) | maskPattern
      const bits = QRUtil.getBCHTypeInfo(data)
      for (let i = 0; i < 15; i++) {
        const mod = !test && ((bits >> i) & 1) === 1
        if (i < 6) this.modules[i][8] = mod
        else if (i < 8) this.modules[i + 1][8] = mod
        else this.modules[this.moduleCount - 15 + i][8] = mod
      }
      for (let i = 0; i < 15; i++) {
        const mod = !test && ((bits >> i) & 1) === 1
        if (i < 8) this.modules[8][this.moduleCount - i - 1] = mod
        else if (i < 9) this.modules[8][15 - i - 1 + 1] = mod
        else this.modules[8][15 - i - 1] = mod
      }
      this.modules[this.moduleCount - 8][8] = !test
    },
    mapData: function (data, maskPattern) {
      let inc = -1
      let row = this.moduleCount - 1
      let bitIndex = 7
      let byteIndex = 0
      for (let col = this.moduleCount - 1; col > 0; col -= 2) {
        if (col === 6) col--
        while (true) {
          for (let c = 0; c < 2; c++) {
            if (this.modules[row][col - c] === null) {
              let dark = false
              if (byteIndex < data.length) dark = ((data[byteIndex] >>> bitIndex) & 1) === 1
              if (QRUtil.getMask(maskPattern, row, col - c)) dark = !dark
              this.modules[row][col - c] = dark
              bitIndex--
              if (bitIndex === -1) {
                byteIndex++
                bitIndex = 7
              }
            }
          }
          row += inc
          if (row < 0 || this.moduleCount <= row) {
            row -= inc
            inc = -inc
            break
          }
        }
      }
    }
  }

  QRCode.PAD0 = 0xec
  QRCode.PAD1 = 0x11

  QRCode.createData = function (typeNumber, errorCorrectLevel, dataList) {
    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel)
    const buffer = new QRBitBuffer()
    for (let i = 0; i < dataList.length; i++) {
      const data = dataList[i]
      buffer.put(data.mode, 4)
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber))
      data.write(buffer)
    }
    let totalDataCount = 0
    for (let i = 0; i < rsBlocks.length; i++) {
      totalDataCount += rsBlocks[i].dataCount
    }
    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw new Error('code length overflow')
    }
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) buffer.put(0, 4)
    while (buffer.getLengthInBits() % 8 !== 0) buffer.putBit(false)
    while (buffer.getLengthInBits() < totalDataCount * 8) {
      buffer.put(QRCode.PAD0, 8)
      if (buffer.getLengthInBits() >= totalDataCount * 8) break
      buffer.put(QRCode.PAD1, 8)
    }
    return QRCode.createBytes(buffer, rsBlocks)
  }

  QRCode.createBytes = function (buffer, rsBlocks) {
    let offset = 0
    let maxDcCount = 0
    let maxEcCount = 0
    const dcdata = new Array(rsBlocks.length)
    const ecdata = new Array(rsBlocks.length)
    for (let r = 0; r < rsBlocks.length; r++) {
      const dcCount = rsBlocks[r].dataCount
      const ecCount = rsBlocks[r].totalCount - dcCount
      maxDcCount = Math.max(maxDcCount, dcCount)
      maxEcCount = Math.max(maxEcCount, ecCount)
      dcdata[r] = new Array(dcCount)
      for (let i = 0; i < dcdata[r].length; i++) {
        dcdata[r][i] = buffer.buffer[i + offset]
      }
      offset += dcCount
      const rsPoly = QRRSBlock.getErrorCorrectPolynomial(ecCount)
      const rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1)
      const modPoly = rawPoly.mod(rsPoly)
      ecdata[r] = new Array(rsPoly.getLength() - 1)
      for (let i = 0; i < ecdata[r].length; i++) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length
        ecdata[r][i] = modIndex >= 0 ? modPoly.get(modIndex) : 0
      }
    }
    const totalCodeCount = rsBlocks.reduce((sum, item) => sum + item.totalCount, 0)
    const data = new Array(totalCodeCount)
    let index = 0
    for (let i = 0; i < maxDcCount; i++) {
      for (let r = 0; r < rsBlocks.length; r++) {
        if (i < dcdata[r].length) data[index++] = dcdata[r][i]
      }
    }
    for (let i = 0; i < maxEcCount; i++) {
      for (let r = 0; r < rsBlocks.length; r++) {
        if (i < ecdata[r].length) data[index++] = ecdata[r][i]
      }
    }
    return data
  }

const QRMode = { MODE_8BIT_BYTE: 1 }
const QRErrorCorrectLevel = { L: 0, M: 1, Q: 2, H: 3 }
  const QRMaskPattern = {
    PATTERN000: 0,
    PATTERN001: 1,
    PATTERN010: 2,
    PATTERN011: 3,
    PATTERN100: 4,
    PATTERN101: 5,
    PATTERN110: 6,
    PATTERN111: 7
  }

const QRUtil = {
  PATTERN_POSITION_TABLE: [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ],
    G15: 0b10100110111,
    G18: 0b111011111000100,
    G15_MASK: 0b101010000010010,
    getBCHTypeNumber: function (data) {
      let d = data << 12
      while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
        d ^= QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18))
      }
      return ((data << 12) | d) >>> 0
    },
    getBCHTypeInfo: function (data) {
      let d = data << 10
      while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
        d ^= QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15))
      }
      return (((data << 10) | d) ^ QRUtil.G15_MASK) >>> 0
    },
    getBCHDigit: function (data) {
      let digit = 0
      while (data !== 0) {
        digit++
        data >>>= 1
      }
      return digit
    },
    getPatternPosition: function (typeNumber) {
      return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1]
    },
    getMask: function (maskPattern, i, j) {
      switch (maskPattern) {
        case QRMaskPattern.PATTERN000:
          return (i + j) % 2 === 0
        case QRMaskPattern.PATTERN001:
          return i % 2 === 0
        case QRMaskPattern.PATTERN010:
          return j % 3 === 0
        case QRMaskPattern.PATTERN011:
          return (i + j) % 3 === 0
        case QRMaskPattern.PATTERN100:
          return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0
        case QRMaskPattern.PATTERN101:
          return ((i * j) % 2) + ((i * j) % 3) === 0
        case QRMaskPattern.PATTERN110:
          return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0
        case QRMaskPattern.PATTERN111:
          return (((i + j) % 2) + ((i * j) % 3)) % 2 === 0
        default:
          throw new Error(`bad maskPattern:${maskPattern}`)
      }
    },
    getLostPoint: function (qrCode) {
      const moduleCount = qrCode.getModuleCount()
      let lostPoint = 0
      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount; col++) {
          let sameCount = 0
          const dark = qrCode.isDark(row, col)
          for (let r = -1; r <= 1; r++) {
            if (row + r < 0 || moduleCount <= row + r) continue
            for (let c = -1; c <= 1; c++) {
              if (col + c < 0 || moduleCount <= col + c) continue
              if (r === 0 && c === 0) continue
              if (dark === qrCode.isDark(row + r, col + c)) sameCount++
            }
          }
          if (sameCount > 5) lostPoint += 3 + sameCount - 5
        }
      }
      for (let row = 0; row < moduleCount - 1; row++) {
        for (let col = 0; col < moduleCount - 1; col++) {
          const count =
            (qrCode.isDark(row, col) ? 1 : 0) +
            (qrCode.isDark(row + 1, col) ? 1 : 0) +
            (qrCode.isDark(row, col + 1) ? 1 : 0) +
            (qrCode.isDark(row + 1, col + 1) ? 1 : 0)
          if (count === 0 || count === 4) lostPoint += 3
        }
      }
      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount - 6; col++) {
          if (
            qrCode.isDark(row, col) &&
            !qrCode.isDark(row, col + 1) &&
            qrCode.isDark(row, col + 2) &&
            qrCode.isDark(row, col + 3) &&
            qrCode.isDark(row, col + 4) &&
            !qrCode.isDark(row, col + 5) &&
            qrCode.isDark(row, col + 6)
          ) {
            lostPoint += 40
          }
        }
      }
      for (let col = 0; col < moduleCount; col++) {
        for (let row = 0; row < moduleCount - 6; row++) {
          if (
            qrCode.isDark(row, col) &&
            !qrCode.isDark(row + 1, col) &&
            qrCode.isDark(row + 2, col) &&
            qrCode.isDark(row + 3, col) &&
            qrCode.isDark(row + 4, col) &&
            !qrCode.isDark(row + 5, col) &&
            qrCode.isDark(row + 6, col)
          ) {
            lostPoint += 40
          }
        }
      }
      let darkCount = 0
      for (let col = 0; col < moduleCount; col++) {
        for (let row = 0; row < moduleCount; row++) {
          if (qrCode.isDark(row, col)) darkCount++
        }
      }
      const ratio = Math.abs((100 * darkCount) / moduleCount / moduleCount - 50) / 5
      lostPoint += ratio * 10
      return lostPoint
    },
    getLengthInBits: function (mode, type) {
      if (1 <= type && type < 10) {
        switch (mode) {
          case QRMode.MODE_8BIT_BYTE:
            return 8
        }
      } else if (type < 27) {
        switch (mode) {
          case QRMode.MODE_8BIT_BYTE:
            return 16
        }
      } else if (type < 41) {
        switch (mode) {
          case QRMode.MODE_8BIT_BYTE:
            return 16
        }
      }
      return 0
    }
  }

  const QRMath = {
    glog: function (n) {
      if (n < 1) throw new Error(`glog(${n})`)
      return QRMath.LOG_TABLE[n]
    },
    gexp: function (n) {
      while (n < 0) n += 255
      while (n >= 256) n -= 255
      return QRMath.EXP_TABLE[n]
    },
    EXP_TABLE: new Array(256),
    LOG_TABLE: new Array(256)
  }

  for (let i = 0; i < 8; i++) QRMath.EXP_TABLE[i] = 1 << i
  for (let i = 8; i < 256; i++) {
    QRMath.EXP_TABLE[i] =
      QRMath.EXP_TABLE[i - 4] ^
      QRMath.EXP_TABLE[i - 5] ^
      QRMath.EXP_TABLE[i - 6] ^
      QRMath.EXP_TABLE[i - 8]
  }
  for (let i = 0; i < 255; i++) QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]] = i

  function QRPolynomial(num, shift) {
    if (num.length === undefined) throw new Error('QRPolynomial error')
    let offset = 0
    while (offset < num.length && num[offset] === 0) offset++
    this.num = new Array(num.length - offset)
    for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset]
    this.shift = shift
  }
  QRPolynomial.prototype = {
    getLength: function () {
      return this.num.length
    },
    get: function (index) {
      return this.num[index]
    },
    multiply: function (e) {
      const num = new Array(this.getLength() + e.getLength() - 1)
      for (let i = 0; i < this.getLength(); i++) {
        for (let j = 0; j < e.getLength(); j++) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)))
        }
      }
      return new QRPolynomial(num, 0)
    },
    mod: function (e) {
      if (this.getLength() - e.getLength() < 0) return this
      const num = new Array(this.getLength())
      const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0))
      for (let i = 0; i < this.getLength(); i++) num[i] = this.get(i)
      for (let j = 0; j < e.getLength(); j++) {
        num[j] ^= QRMath.gexp(QRMath.glog(e.get(j)) + ratio)
      }
      return new QRPolynomial(num, 0).mod(e)
    }
  }

  function QRRSBlock(totalCount, dataCount) {
    this.totalCount = totalCount
    this.dataCount = dataCount
  }
  QRRSBlock.RS_BLOCK_TABLE = [
    // type 1-40, four error levels L,M,Q,H per type
    1, 26, 19, 1, 26, 16, 1, 26, 13, 1, 26, 9,
    1, 44, 34, 1, 44, 28, 1, 44, 22, 1, 44, 16,
    1, 70, 55, 1, 70, 44, 2, 35, 17, 2, 35, 13,
    1, 100, 80, 2, 50, 32, 2, 50, 24, 4, 25, 9,
    1, 134, 108, 2, 67, 43, 2, 33, 15, 2, 33, 11,
    2, 86, 68, 4, 43, 27, 4, 43, 19, 4, 43, 15,
    2, 98, 78, 4, 49, 31, 2, 32, 14, 4, 39, 13,
    2, 121, 97, 2, 60, 38, 4, 40, 18, 4, 40, 14,
    2, 146, 116, 3, 58, 36, 4, 36, 16, 4, 36, 12,
    2, 86, 68, 4, 69, 43, 6, 43, 19, 6, 43, 15,
    4, 101, 81, 1, 80, 50, 4, 50, 22, 3, 36, 12,
    2, 116, 92, 6, 58, 36, 4, 46, 20, 7, 42, 14,
    4, 133, 107, 8, 59, 37, 8, 44, 20, 12, 33, 11,
    3, 145, 115, 4, 64, 40, 11, 36, 16, 11, 36, 12,
    5, 109, 87, 5, 65, 41, 5, 54, 24, 11, 36, 12,
    5, 122, 98, 7, 73, 45, 15, 43, 19, 3, 45, 15,
    1, 135, 107, 10, 74, 46, 1, 50, 22, 2, 42, 14,
    5, 150, 120, 9, 69, 43, 17, 50, 22, 2, 42, 14,
    3, 141, 113, 3, 70, 44, 17, 47, 21, 9, 39, 13,
    3, 135, 107, 3, 67, 41, 15, 54, 24, 15, 43, 15,
    4, 144, 116, 17, 68, 42, 17, 50, 22, 19, 46, 16,
    2, 139, 111, 17, 74, 46, 7, 54, 24, 34, 37, 13,
    4, 151, 121, 4, 75, 47, 11, 54, 24, 16, 45, 15,
    6, 147, 117, 6, 73, 45, 11, 54, 24, 30, 46, 16,
    8, 132, 106, 8, 75, 47, 7, 54, 24, 22, 45, 15,
    10, 142, 114, 19, 74, 46, 28, 50, 22, 33, 46, 16,
    8, 152, 122, 22, 73, 45, 8, 53, 23, 12, 45, 15,
    3, 147, 117, 3, 73, 45, 4, 54, 24, 11, 45, 15,
    7, 146, 116, 21, 73, 45, 1, 53, 23, 19, 45, 15,
    5, 145, 115, 19, 75, 47, 15, 54, 24, 23, 45, 15,
    13, 145, 115, 2, 74, 46, 17, 50, 22, 23, 45, 15,
    17, 145, 115, 10, 74, 46, 17, 50, 22, 19, 45, 15,
    17, 145, 115, 14, 74, 46, 13, 54, 24, 15, 45, 15,
    13, 145, 115, 14, 74, 46, 13, 54, 24, 15, 45, 15,
    12, 151, 121, 12, 75, 47, 12, 54, 24, 15, 45, 15,
    6, 151, 121, 6, 75, 47, 6, 54, 24, 7, 45, 15,
    17, 152, 122, 29, 74, 46, 17, 50, 22, 19, 45, 15,
    4, 152, 122, 13, 74, 46, 29, 54, 24, 11, 45, 15,
    20, 147, 117, 40, 75, 47, 7, 54, 24, 19, 45, 15,
    19, 148, 118, 18, 75, 47, 18, 54, 24, 31, 45, 15,
    18, 151, 121, 34, 74, 46, 34, 54, 24, 13, 45, 15,
    20, 147, 117, 16, 75, 47, 32, 54, 24, 7, 45, 15
  ]
  QRRSBlock.getRSBlocks = function (typeNumber, errorCorrectLevel) {
    const rsBlock = QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + errorCorrectLevel]
    if (!rsBlock) throw new Error('bad rs block')
    const length = rsBlock.length / 3
    const list = []
    for (let i = 0; i < length; i++) {
      const count = rsBlock[i * 3 + 0]
      const totalCount = rsBlock[i * 3 + 1]
      const dataCount = rsBlock[i * 3 + 2]
      for (let j = 0; j < count; j++) {
        list.push(new QRRSBlock(totalCount, dataCount))
      }
    }
    return list
  }
  QRRSBlock.getErrorCorrectPolynomial = function (degree) {
    let a = new QRPolynomial([1], 0)
    for (let i = 0; i < degree; i++) {
      a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0))
    }
    return a
  }

  function QRBitBuffer() {
    this.buffer = []
    this.length = 0
  }
  QRBitBuffer.prototype = {
    get: function (index) {
      const bufIndex = Math.floor(index / 8)
      return ((this.buffer[bufIndex] >>> (7 - (index % 8))) & 1) === 1
    },
    put: function (num, length) {
      for (let i = 0; i < length; i++) {
        this.putBit(((num >>> (length - i - 1)) & 1) === 1)
      }
    },
    getLengthInBits: function () {
      return this.length
    },
    putBit: function (bit) {
      const bufIndex = Math.floor(this.length / 8)
      if (this.buffer.length <= bufIndex) this.buffer.push(0)
      if (bit) this.buffer[bufIndex] |= 0x80 >>> this.length % 8
      this.length++
    }
  }

  return {
    QRCode,
    QRUtil,
    QRErrorCorrectLevel
  }
})()

function createQrInstance(text, errorCorrectLevel, maxType = 40) {
  for (let type = 4; type <= maxType; type++) {
    try {
      const qrCode = new QR.QRCode(type, errorCorrectLevel)
      qrCode.addData(text)
      qrCode.make()
      return qrCode
    } catch (error) {
      if (!(error && /code length overflow/i.test(error.message || ''))) {
        throw error
      }
      // try next typeNumber
    }
  }
  throw new Error('code length overflow')
}

function drawQrcode(options) {
  const {
    canvasId,
    text,
    width = 240,
    height = 240,
    foreground = '#000000',
    background = '#ffffff',
    typeNumber,
    componentInstance
  } = options
  if (!canvasId || !text) throw new Error('canvasId and text are required')

  const qrCode = createQrInstance(text, QR.QRErrorCorrectLevel.H, typeNumber || 40)
  const count = qrCode.getModuleCount()
  const tileW = width / count
  const tileH = height / count
  const ctx = (componentInstance || wx).createCanvasContext(canvasId)
  ctx.setFillStyle(background)
  ctx.fillRect(0, 0, width, height)
  ctx.setFillStyle(foreground)
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qrCode.isDark(row, col)) {
        const w = Math.ceil((col + 1) * tileW) - Math.floor(col * tileW)
        const h = Math.ceil((row + 1) * tileH) - Math.floor(row * tileH)
        ctx.fillRect(Math.round(col * tileW), Math.round(row * tileH), w, h)
      }
    }
  }
  ctx.draw()
}

module.exports = drawQrcode

