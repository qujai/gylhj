import Toast from 'tdesign-miniprogram/toast/index'

type UploadMeta = {
  fileType: string
  name: string
  fileID: string
  size: number
  url: string
  tempUrl?: string
}

type AwardRecord = {
  id: string
  title: string
  description: string
  date: string
  files: UploadMeta[]
  createdAt: number
}

const UPLOAD_FOLDER = 'award-vault'

Page({
  data: {
    form: {
      title: '',
      description: '',
      date: '',
      files: [] as UploadMeta[]
    },
    uploadFiles: [] as WechatMiniprogram.UploadFile[],
    uploadMediaType: ['image', 'video', 'file'],
    uploadMax: 8,
    submitting: false,
    awardsExpanded: false,
    awardsLoading: false,
    awards: [] as AwardRecord[]
  },

  onLoad() {
    this.setUploadDate()
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  setUploadDate() {
    const now = new Date()
    const formatted = [
      now.getFullYear(),
      (`0${now.getMonth() + 1}`).slice(-2),
      (`0${now.getDate()}`).slice(-2)
    ].join('-')
    this.setData({ 'form.date': formatted })
  },

  onFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as 'title' | 'description'
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  async onUploadSuccess(e: WechatMiniprogram.CustomEvent<{ files: WechatMiniprogram.UploadFile[] }>) {
    const files = e.detail.files || []
    const uploadFiles: WechatMiniprogram.UploadFile[] = []
    const metaFiles: UploadMeta[] = []

    for (const item of files) {
      let fileID = item.fileID || item.response?.fileID || ''
      let url = item.url || item.tempFilePath || fileID

      if (!fileID && (item.tempFilePath || item.url)) {
        try {
          const extMatch = (item.name || '').match(/\.[^.]+$/)
          const ext = extMatch ? extMatch[0] : ''
          const res = await wx.cloud.uploadFile({
            cloudPath: `${UPLOAD_FOLDER}/${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`,
            filePath: item.tempFilePath || item.url!
          })
          fileID = res.fileID
          url = res.fileID
          item.fileID = res.fileID
        } catch (error) {
          console.error('award upload failed', error)
          Toast({ context: this, selector: '#award-toast', icon: 'error', message: '文件上传失败，请重试' })
        }
      }

      uploadFiles.push(item)
      metaFiles.push({
        fileType: item.type || '',
        name: item.name || '',
        fileID: fileID || '',
        size: item.size || 0,
        url: url || '',
        tempUrl: ''
      })
    }

    this.setData({ uploadFiles, 'form.files': metaFiles })
  },

  onUploadRemove(e: WechatMiniprogram.CustomEvent<{ index: number }>) {
    const index = e.detail.index
    const files = [...this.data.uploadFiles]
    const metaFiles = [...this.data.form.files]
    const target = metaFiles[index]
    files.splice(index, 1)
    metaFiles.splice(index, 1)
    this.setData({ uploadFiles: files, 'form.files': metaFiles })
    if (target?.fileID) {
      wx.cloud.deleteFile({ fileList: [target.fileID] }).catch(console.warn)
    }
  },

  onSubmit() {
    const { title, description, date, files } = this.data.form
    if (!title.trim()) {
      Toast({ context: this, selector: '#award-toast', message: '请填写获奖主题' })
      return
    }
    if (!files.length) {
      Toast({ context: this, selector: '#award-toast', message: '请至少上传一份素材' })
      return
    }

    this.setData({ submitting: true })
    wx.cloud
      .callFunction({
        name: 'award',
        data: {
          action: 'submit',
          payload: {
            title: title.trim(),
            description: description.trim(),
            date,
            files
          }
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '提交失败')
        }
        Toast({ context: this, selector: '#award-toast', message: '已提交到云奖库' })
        this.resetForm()
        if (this.data.awardsExpanded) {
          this.fetchMyAwards()
        }
      })
      .catch((error: Error) => {
        console.error('award submit failed', error)
        Toast({ context: this, selector: '#award-toast', icon: 'error', message: error.message || '提交失败，请稍后重试' })
      })
      .finally(() => {
        this.setData({ submitting: false })
      })
  },

  resetForm() {
    this.setData({
      form: {
        title: '',
        description: '',
        date: this.data.form.date,
        files: []
      },
      uploadFiles: []
    })
    this.setUploadDate()
  },

  onToggleAwards() {
    const expanded = !this.data.awardsExpanded
    this.setData({ awardsExpanded: expanded })
    if (expanded && !this.data.awards.length) {
      this.fetchMyAwards()
    }
  },

  async fetchMyAwards() {
    if (this.data.awardsLoading) return
    this.setData({ awardsLoading: true })
    try {
      const res = await wx.cloud.callFunction({
        name: 'award',
        data: { action: 'list' }
      })
      const records = Array.isArray(res.result?.data) ? res.result.data : []
      const normalized: AwardRecord[] = records.map((item: any) => ({
        id: item._id || item.id || `${item.title || 'record'}-${item.createdAt || Date.now()}`,
        title: item.title || '未命名获奖',
        description: item.description || '',
        date: item.date || '',
        files: Array.isArray(item.files) ? item.files : [],
        createdAt: item.createdAt || 0
      }))

      const fileIds = Array.from(
        new Set(
          normalized
            .flatMap((record) => record.files)
            .map((file) => file.fileID)
            .filter((id): id is string => !!id && id.startsWith('cloud://'))
        )
      )

      let urlMap: Record<string, string> = {}
      if (fileIds.length) {
        try {
          const tempRes = await wx.cloud.getTempFileURL({ fileList: fileIds })
          urlMap = (tempRes.fileList || []).reduce<Record<string, string>>((acc, cur) => {
            if (cur.fileID && cur.tempFileURL) {
              acc[cur.fileID] = cur.tempFileURL
            }
            return acc
          }, {})
        } catch (error) {
          console.warn('fetch award temp url failed', error)
        }
      }

      const awards = normalized.map((record) => ({
        ...record,
        files: record.files.map((file: any) => ({
          fileType: file.fileType || '',
          name: file.name || '',
          fileID: file.fileID || '',
          size: file.size || 0,
          url: file.url || '',
          tempUrl: (file.fileID && urlMap[file.fileID]) || file.url || ''
        }))
      }))

      this.setData({ awards })
    } catch (error) {
      console.error('fetch awards failed', error)
      Toast({ context: this, selector: '#award-toast', icon: 'error', message: '奖库记录获取失败' })
    } finally {
      this.setData({ awardsLoading: false })
    }
  },

  onDeleteAward(e: WechatMiniprogram.BaseEvent) {
    const { id, title } = e.currentTarget.dataset as { id?: string; title?: string }
    if (!id) return
    wx.showModal({
      title: '删除确认',
      content: `确定要删除“${title || '该获奖'}”记录吗？`,
      confirmText: '删除',
      confirmColor: '#d54941',
      success: (res) => {
        if (res.confirm) {
          this.deleteAward(id)
        }
      }
    })
  },

  deleteAward(id: string) {
    wx.showLoading({ title: '删除中...', mask: true })
    wx.cloud
      .callFunction({
        name: 'award',
        data: { action: 'remove', id }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '删除失败')
        }
        Toast({ context: this, selector: '#award-toast', message: '已删除该记录' })
        this.setData({
          awards: this.data.awards.filter((item) => item.id !== id)
        })
      })
      .catch((error: Error) => {
        console.error('delete award failed', error)
        Toast({ context: this, selector: '#award-toast', icon: 'error', message: error.message || '删除失败，请稍后重试' })
      })
      .finally(() => {
        wx.hideLoading()
      })
  },

  async onDownloadFile(e: WechatMiniprogram.BaseEvent) {
    e.stopPropagation?.()
    const dataset = e.currentTarget.dataset as {
      url?: string
      fileid?: string
      filetype?: string
      name?: string
    }
    let fileID = dataset?.fileid || ''
    const rawUrl = dataset?.url || ''
    const fileType = dataset?.filetype || ''
    const fileName = dataset?.name || '附件'

    if (!fileID && rawUrl.startsWith('cloud://')) {
      fileID = rawUrl
    }

    const ensureUrl = async () => {
      if (rawUrl && /^https?:\/\//.test(rawUrl)) {
        return rawUrl
      }
      if (fileID) {
        try {
          const res = await wx.cloud.getTempFileURL({ fileList: [fileID] })
          const temp = res.fileList?.[0]?.tempFileURL || ''
          if (temp) {
            return temp
          }
        } catch (error) {
          console.warn('get temp url failed', error)
        }
      }
      if (rawUrl && rawUrl.startsWith('cloud://')) {
        try {
          const res = await wx.cloud.getTempFileURL({ fileList: [rawUrl] })
          return res.fileList?.[0]?.tempFileURL || ''
        } catch (error) {
          console.warn('get temp url via rawUrl failed', error)
        }
      }
      return rawUrl
    }

    wx.showLoading({ title: '下载中...', mask: true })
    try {
      let filePath = ''
      const tempUrl = await ensureUrl()
      if (tempUrl) {
        try {
          const res = await wx.downloadFile({ url: tempUrl })
          if (res.statusCode === 200) {
            filePath = res.tempFilePath
          } else {
            console.warn('download temp url failed', res)
          }
        } catch (error) {
          console.warn('wx.downloadFile temp url failed', error)
        }
      }

      if (!filePath && fileID) {
        try {
          const downloadRes = await wx.cloud.downloadFile({ fileID })
          filePath = downloadRes.tempFilePath
        } catch (error) {
          console.warn('wx.cloud.downloadFile failed', error)
        }
      }

      if (!filePath && rawUrl && /^https?:\/\//.test(rawUrl)) {
        try {
          const res = await wx.downloadFile({ url: rawUrl })
          if (res.statusCode === 200) {
            filePath = res.tempFilePath
          } else {
            console.warn('download raw url failed', res)
          }
        } catch (error) {
          console.warn('wx.downloadFile raw url failed', error)
        }
      }

      if (!filePath) {
        throw new Error('文件暂不可下载')
      }

      const saveTempFile = (tempFile: string) =>
        new Promise<string>((resolve) => {
          const fs = (wx as any).getFileSystemManager?.()
          if (fs && typeof fs.saveFile === 'function') {
            fs.saveFile({
              tempFilePath: tempFile,
              success: (res: any) => resolve(res.savedFilePath || ''),
              fail: () => resolve('')
            })
            return
          }
          wx.saveFile({
            tempFilePath: tempFile,
            success: (res) => resolve(res.savedFilePath || ''),
            fail: () => resolve('')
          })
        })

      const savedPath = await saveTempFile(filePath)

      const finalPath = savedPath || filePath

      if (fileType === 'image') {
        Toast({
          context: this,
          selector: '#award-toast',
          message: savedPath ? '图片已保存到本地，可进入相册查看' : '图片已下载，可预览后另存'
        })
        wx.previewImage({ urls: [finalPath], current: finalPath })
        return
      }

      if (fileType === 'video') {
        Toast({
          context: this,
          selector: '#award-toast',
          message: savedPath ? '视频已保存，可在文件管理中查看' : '视频已下载，正在预览'
        })
        wx.previewMedia({
          sources: [{ url: finalPath, type: 'video', name: fileName }]
        })
        return
      }

      wx.openDocument({
        filePath: finalPath,
        showMenu: true,
        success: () => {
          Toast({
            context: this,
            selector: '#award-toast',
            message: savedPath ? '文件已保存并打开' : '文件已打开，可使用右上角菜单保存'
          })
        },
        fail: () => {
          const message = savedPath
            ? '文件已保存，可在我的文件中查看'
            : '文件已下载，当前环境不支持直接打开'
          Toast({ context: this, selector: '#award-toast', icon: 'error', message })
        }
      })
    } catch (error) {
      console.error('download award file failed', error)
      Toast({ context: this, selector: '#award-toast', icon: 'error', message: '文件下载失败，请稍后重试' })
    } finally {
      wx.hideLoading()
    }
  }
})

export {}

