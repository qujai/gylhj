import Toast from 'tdesign-miniprogram/toast/index'

const DRAFT_KEY = 'contributionDraft'

Page({
  data: {
    specialArticleId: '',
    form: {
      title: '',
      name: '',
      gradeClass: '',
      phone: '',
      description: '',
      files: [] as any[],
      agree: false
    },
    uploadFiles: [] as WechatMiniprogram.UploadFile[],
    uploadMediaType: ['image', 'video', 'file'],
    uploadMax: 10,
    uploadDisabled: false,
    submitting: false,
    sizeLimit: 50 * 1024 * 1024 // 50MB
  },

  onLoad(options: Record<string, string>) {
    const { specialArticleId, title, summary } = options || {}
    if (specialArticleId) {
      this.setData({ specialArticleId })
      if (title) {
        const decodedTitle = decodeURIComponent(title)
        this.setData({ 'form.title': decodedTitle })
        // 更新页面标题
        wx.setNavigationBarTitle({ title: '活动专稿投稿' })
      }
      if (summary) {
        this.setData({ 'form.description': decodeURIComponent(summary) })
      }
    } else {
    this.loadDraft()
    }
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  onFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as keyof typeof this.data.form
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onToggleAgree(e: WechatMiniprogram.CustomEvent<{ checked: boolean }>) {
    this.setData({ 'form.agree': e.detail.checked })
  },

  async onUploadSuccess(e: WechatMiniprogram.CustomEvent<{ files: WechatMiniprogram.UploadFile[] }>) {
    const files = e.detail.files || []
    const mapped: any[] = []

    if (files.length === 0) {
      this.setData({ uploadFiles: [], 'form.files': [] })
      return
    }

    wx.showLoading({ title: '上传中...', mask: true })

    try {
      // 处理每个文件
      const processedFiles = await Promise.all(
        files.map(async (item, index) => {
      let fileID = item.fileID || item.response?.fileID || ''
          let url = fileID || item.url || item.tempFilePath || ''
          
          // 如果还没有 fileID，需要上传到云存储
      if (!fileID && (item.tempFilePath || item.url)) {
        try {
          const extMatch = (item.name || '').match(/\.[^.]+$/)
          const ext = extMatch ? extMatch[0] : ''
          const filePath = item.tempFilePath || item.url!
          const res = await wx.cloud.uploadFile({
                cloudPath: `contributions/${Date.now()}-${Math.random().toString(36).slice(2)}-${index}${ext}`,
            filePath
          })
          fileID = res.fileID
          url = res.fileID
          item.fileID = res.fileID
              
              // 如果是图片，尝试获取临时URL用于预览
              if (item.type === 'image' || /\.(jpg|jpeg|png|gif|webp)$/i.test(item.name || '')) {
                try {
                  const tempRes = await wx.cloud.getTempFileURL({ fileList: [fileID] })
                  if (tempRes.fileList && tempRes.fileList[0]?.tempFileURL) {
                    url = tempRes.fileList[0].tempFileURL
                  }
                } catch (e) {
                  console.warn('获取图片预览URL失败', e)
                }
              }
        } catch (error) {
          console.error('upload to cloud failed', error)
              Toast({
                context: this,
                selector: '#contribution-toast',
                icon: 'error',
                message: `文件 ${item.name || '未知'} 上传失败`
              })
              throw error
            }
          } else if (fileID && fileID.startsWith('cloud://')) {
            // 如果是云存储文件ID，尝试获取临时URL（仅图片）
            if (item.type === 'image' || /\.(jpg|jpeg|png|gif|webp)$/i.test(item.name || '')) {
              try {
                const tempRes = await wx.cloud.getTempFileURL({ fileList: [fileID] })
                if (tempRes.fileList && tempRes.fileList[0]?.tempFileURL) {
                  url = tempRes.fileList[0].tempFileURL
                }
              } catch (e) {
                console.warn('获取图片预览URL失败', e)
              }
            }
          }

          // 确定文件类型
          const fileName = item.name || '文件'
          let fileType = item.type || 'file'
          const extMatch = fileName.match(/\.[^.]+$/)
          const ext = extMatch ? extMatch[0].toLowerCase() : ''
          
          if (fileType === 'file' || !fileType) {
            if (/\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(ext)) {
              fileType = 'image'
            } else if (/\.(mp4|avi|mov|wmv|flv|mkv)$/i.test(ext)) {
              fileType = 'video'
            } else {
              // 文档文件保持为 'file'，但 t-upload 可能不支持，我们使用 'image' 作为占位
              // 或者设置为 undefined，让组件自己处理
              fileType = 'file'
            }
          }

          // 构建上传文件对象（用于 t-upload 组件显示）
          // 注意：t-upload 的 UploadFile 类型只支持 'image' | 'video'，不支持 'file'
          // 对于文档文件，我们需要特殊处理
          const uploadFile: any = {
            url: url || fileID || fileName, // 确保有 url
            name: fileName, // 文件名很重要，组件会显示它
        size: item.size || 0,
            fileID: fileID,
            status: 'done' as const
          }

          // 根据文件类型设置不同的属性
          if (fileType === 'image') {
            uploadFile.type = 'image'
            // 如果是图片，设置 thumb（缩略图）
            if (url) {
              uploadFile.thumb = url
            }
          } else if (fileType === 'video') {
            uploadFile.type = 'video'
            // 视频文件可能需要 poster（封面）
            if (url) {
              uploadFile.poster = url
            }
          } else {
            // 文档文件（Word、PDF、PPT等）
            // 创建一个带文件图标的占位符图片，显示文件类型
            const fileIconText = this.getFileTypeIcon(ext)
            const placeholderImage = `data:image/svg+xml;base64,${this.createDocumentPlaceholder(fileIconText)}`
            
            uploadFile.type = 'image' // 必须设置为 'image' 或 'video'
            uploadFile.url = placeholderImage // 使用占位符图片，避免加载失败
            uploadFile.thumb = placeholderImage // 设置缩略图为占位符
            // 文件名已经在 uploadFile.name 中设置，组件会自动显示在占位符下方
            uploadFile.isDocument = true // 标记为文档，供其他用途使用
            uploadFile.fileExtension = ext.replace('.', '') // 保存文件扩展名
            uploadFile.originalFileID = fileID // 保存原始文件 ID，用于后续下载等操作
            
            console.log(`文档文件已上传: ${fileName}, fileID: ${fileID}, 扩展名: ${ext}`)
          }

          // 构建元数据（用于提交）
          const metaFile = {
            fileType: fileType,
            name: fileName,
            fileID: fileID,
            size: item.size || 0,
            url: fileID || url
          }

          mapped.push(metaFile)
          return uploadFile
        })
      )

      // 更新数据
      this.setData({ 
        uploadFiles: processedFiles, 
        'form.files': mapped 
      })

      wx.hideLoading()
      if (processedFiles.length > 0) {
        Toast({
          context: this,
          selector: '#contribution-toast',
          message: `成功上传 ${processedFiles.length} 个文件`
        })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('处理上传文件失败', error)
      Toast({
        context: this,
        selector: '#contribution-toast',
        icon: 'error',
        message: '处理上传文件失败'
      })
    }
  },

  onUploadRemove(e: WechatMiniprogram.CustomEvent<{ index: number }>) {
    const index = e.detail.index
    const fileId = this.data.form.files[index]?.fileID
    const files = [...this.data.uploadFiles]
    const metaFiles = [...this.data.form.files]
    files.splice(index, 1)
    metaFiles.splice(index, 1)
    this.setData({ uploadFiles: files, 'form.files': metaFiles })
    if (fileId) {
      wx.cloud.deleteFile({ fileList: [fileId] }).catch(console.warn)
    }
  },

  onUploadFail(e: WechatMiniprogram.CustomEvent) {
    // 处理上传失败的情况
    console.error('上传失败', e)
    const errorDetail = (e.detail as any)?.err || e.detail
    console.error('上传失败详情:', JSON.stringify(errorDetail, null, 2))
    
    // 检查是否是文件选择失败（用户取消选择等情况）
    const errMsg = errorDetail?.errMsg || String(errorDetail?.errMsg || '')
    if (errMsg.includes('cancel') || errMsg.includes('取消') || errMsg.includes('选择')) {
      // 用户取消选择，不显示错误
      console.log('用户取消文件选择或选择失败')
      wx.hideLoading() // 确保隐藏加载提示
      return
    }
    
    let errorMessage = '上传失败，请重试'
    if (errorDetail?.errMsg) {
      errorMessage = errorDetail.errMsg
    } else if (errorDetail?.message) {
      errorMessage = errorDetail.message
    } else if (typeof errorDetail === 'string') {
      errorMessage = errorDetail
    }
    
    wx.hideLoading() // 确保隐藏加载提示
    
    Toast({
      context: this,
      selector: '#contribution-toast',
      icon: 'error',
      message: errorMessage
    })
  },

  async onSelectDocumentFile() {
    try {
      const remainingCount = this.data.uploadMax - this.data.uploadFiles.length
      if (remainingCount <= 0) {
        Toast({
          context: this,
          selector: '#contribution-toast',
          icon: 'error',
          message: '已达到最大上传数量'
        })
        return
      }

      // 使用 chooseMessageFile 选择文档文件（在真机上可用）
      const res = await new Promise<WechatMiniprogram.ChooseMessageFileSuccessCallbackResult>((resolve, reject) => {
        wx.chooseMessageFile({
          count: remainingCount,
          type: 'file',
          extension: ['doc', 'docx', 'pdf', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'zip', 'rar'],
          success: resolve,
          fail: reject
        })
      })

      if (!res.tempFiles || res.tempFiles.length === 0) {
        return
      }

      // 检查文件大小
      const oversizedFiles = res.tempFiles.filter(file => file.size > this.data.sizeLimit)
      if (oversizedFiles.length > 0) {
        Toast({
          context: this,
          selector: '#contribution-toast',
          icon: 'error',
          message: `文件大小不能超过 50MB`
        })
        return
      }

      wx.showLoading({ title: '上传中...', mask: true })

      // 上传文件到云存储
      const uploadPromises = res.tempFiles.map(async (file, index) => {
        try {
          const extMatch = (file.name || '').match(/\.[^.]+$/)
          const ext = extMatch ? extMatch[0] : ''
          const cloudRes = await wx.cloud.uploadFile({
            cloudPath: `contributions/${Date.now()}-${Math.random().toString(36).slice(2)}-${index}${ext}`,
            filePath: file.path
          })

          // 创建带文件类型图标的占位符图片
          const fileIconText = this.getFileTypeIcon(ext)
          const placeholderImage = `data:image/svg+xml;base64,${this.createDocumentPlaceholder(fileIconText)}`
          
          // 转换为 uploadFile 格式
          const uploadFile: any = {
            url: placeholderImage,
            name: file.name || '文件',
            size: file.size,
            type: 'image', // 使用 image 类型以便显示
            fileID: cloudRes.fileID,
            status: 'done',
            thumb: placeholderImage,
            isDocument: true,
            fileExtension: ext.replace('.', ''),
            originalFileID: cloudRes.fileID
          }

          return {
            uploadFile,
            metaFile: {
              fileType: 'file',
              name: file.name || '文件',
              fileID: cloudRes.fileID,
              size: file.size,
              url: cloudRes.fileID
            }
          }
        } catch (error) {
          console.error('upload file failed', error)
          throw error
        }
      })

      const results = await Promise.all(uploadPromises)
      const newUploadFiles = results.map(r => r.uploadFile)
      const newMetaFiles = results.map(r => r.metaFile)

      // 添加到现有文件列表
      this.setData({
        uploadFiles: [...this.data.uploadFiles, ...newUploadFiles],
        'form.files': [...this.data.form.files, ...newMetaFiles]
      })

      wx.hideLoading()
      Toast({
        context: this,
        selector: '#contribution-toast',
        message: `成功上传 ${results.length} 个文件`
      })
    } catch (error: any) {
      wx.hideLoading()
      console.error('选择文件失败', error)
      if (error.errMsg?.includes('cancel')) {
        // 用户取消选择，不显示错误
        return
      }
      Toast({
        context: this,
        selector: '#contribution-toast',
        icon: 'error',
        message: error?.errMsg || '选择文件失败'
      })
    }
  },

  getFileTypeIcon(ext: string): string {
    const extMap: Record<string, string> = {
      '.doc': 'DOC',
      '.docx': 'DOC',
      '.pdf': 'PDF',
      '.ppt': 'PPT',
      '.pptx': 'PPT',
      '.xls': 'XLS',
      '.xlsx': 'XLS',
      '.txt': 'TXT',
      '.zip': 'ZIP',
      '.rar': 'RAR'
    }
    return extMap[ext.toLowerCase()] || 'FILE'
  },

  createDocumentPlaceholder(text: string): string {
    // 创建一个带文字的文件图标占位符
    const svg = `<svg width="200" height="200" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="200" fill="#f5f5f5" stroke="#ddd" stroke-width="2" rx="4"/>
      <rect x="50" y="50" width="100" height="120" fill="#fff" stroke="#ccc" stroke-width="2" rx="2"/>
      <polygon points="50,50 130,50 150,70 150,170 50,170" fill="#e8e8e8"/>
      <polygon points="130,50 150,70 130,70" fill="#ccc"/>
      <text x="100" y="140" font-size="20" fill="#666" text-anchor="middle" font-weight="bold" font-family="Arial, sans-serif">${text}</text>
    </svg>`
    // 使用 btoa 或手动 base64 编码
    try {
      return btoa(unescape(encodeURIComponent(svg)))
    } catch (e) {
      // 如果 btoa 不可用，使用预编码的版本
      const encodedMap: Record<string, string> = {
        'DOC': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5ET0M8L3RleHQ+PC9zdmc+',
        'PDF': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5QREY8L3RleHQ+PC9zdmc+',
        'PPT': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5QVFQ8L3RleHQ+PC9zdmc+',
        'XLS': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5YTFM8L3RleHQ+PC9zdmc+',
        'TXT': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5UWFQ8L3RleHQ+PC9zdmc+',
        'ZIP': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5aSVA8L3RleHQ+PC9zdmc+',
        'RAR': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5SQVI8L3RleHQ+PC9zdmc+',
        'FILE': 'PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgZmlsbD0iI2Y1ZjVmNSIgc3Ryb2tlPSIjZGRkIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSI0Ii8+PHJlY3QgeD0iNTAiIHk9IjUwIiB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2ZmZiIgc3Ryb2tlPSIjY2NjIiBzdHJva2Utd2lkdGg9IjIiIHJ4PSIyIi8+PHBvbHlnb24gcG9pbnRzPSI1MCw1MCAxMzAsNTAgMTUwLDcwIDE1MCwxNzAgNTAsMTcwIiBmaWxsPSIjZThlOGU4Ii8+PHBvbHlnb24gcG9pbnRzPSIxMzAsNTAgMTUwLDcwIDEzMCw3MCIgZmlsbD0iI2NjYyIvPjx0ZXh0IHg9IjEwMCIgeT0iMTQwIiBmb250LXNpemU9IjIwIiBmaWxsPSIjNjY2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmb250LXdlaWdodD0iYm9sZCIgZm9udC1mYW1pbHk9IkFyaWFsLCBzYW5zLXNlcmlmIj5GSUxFPC90ZXh0Pjwvc3ZnPg=='
      }
      return encodedMap[text] || encodedMap['FILE']
    }
  },

  loadDraft() {
    try {
      const draft = wx.getStorageSync(DRAFT_KEY)
      if (draft && draft.form) {
        this.setData({
          form: { ...this.data.form, ...draft.form },
          uploadFiles: draft.uploadFiles || []
        })
      }
    } catch (error) {
      console.warn('load draft failed', error)
    }
  },

  onSaveDraft() {
    const draft = {
      form: this.data.form,
      uploadFiles: this.data.uploadFiles
    }
    try {
      wx.setStorageSync(DRAFT_KEY, draft)
      Toast({ context: this, selector: '#contribution-toast', message: '草稿已保存，可稍后继续编辑' })
    } catch (error) {
      Toast({ context: this, selector: '#contribution-toast', icon: 'error', message: '草稿保存失败，请稍后重试' })
    }
  },

  onSubmit() {
    const { title, name, gradeClass, phone, description, agree } = this.data.form
    if (!title.trim()) {
      Toast({ context: this, selector: '#contribution-toast', message: '请填写投稿主题' })
      return
    }
    if (!name.trim()) {
      Toast({ context: this, selector: '#contribution-toast', message: '请填写姓名' })
      return
    }
    if (!gradeClass.trim()) {
      Toast({ context: this, selector: '#contribution-toast', message: '请填写所属年级班级' })
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      Toast({ context: this, selector: '#contribution-toast', message: '请输入有效手机号' })
      return
    }
    if (!description.trim()) {
      Toast({ context: this, selector: '#contribution-toast', message: '请填写投稿描述' })
      return
    }
    if (this.data.form.files.length === 0) {
      Toast({ context: this, selector: '#contribution-toast', message: '请上传至少 1 份素材' })
      return
    }
    if (!agree) {
      Toast({ context: this, selector: '#contribution-toast', message: '请先确认内容授权声明' })
      return
    }

    this.setData({ submitting: true })
    const type = this.data.specialArticleId ? 'special' : 'daily'
    const payload: any = {
      title,
      name,
      gradeClass,
      phone,
      description,
      files: this.data.form.files,
      type
    }
    if (this.data.specialArticleId) {
      payload.specialArticleId = this.data.specialArticleId
    }
    wx.cloud
      .callFunction({
        name: 'contribution',
        data: {
          action: 'submit',
          payload
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '提交失败')
        }
        Toast({ context: this, selector: '#contribution-toast', message: '投稿已提交，等待审核', duration: 2200 })
        wx.removeStorageSync(DRAFT_KEY)
        wx.navigateBack({ delta: 1 })
      })
      .catch((error) => {
        Toast({ context: this, selector: '#contribution-toast', icon: 'error', message: error.message || '提交失败，请稍后重试' })
      })
      .finally(() => {
        this.setData({ submitting: false })
      })
  }
})

export {}

