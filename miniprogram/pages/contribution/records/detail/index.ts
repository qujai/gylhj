type DetailRecord = {
  id: string
  title: string
  name: string
  gradeClass: string
  phone: string
  description: string
  files: any[]
  status: string
  reviewerRemark: string
  createdAt: string
  specialArticleId?: string
  specialArticle?: {
    title: string
    summary: string
    endDate: string
    cover?: any
  }
}

Page({
  data: {
    loading: true,
    record: {
      title: '',
      name: '',
      gradeClass: '',
      phone: '',
      description: '',
      files: [] as any[],
      status: 'pending',
      reviewerRemark: '',
      createdAt: ''
    } as DetailRecord,
    statusText: ''
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = options?.id
    if (!id) {
      wx.showToast({ title: '缺少记录ID', icon: 'none' })
      this.setData({ loading: false })
      return
    }
    this.fetchDetail(id)
  },

  fetchDetail(id: string) {
    wx.cloud
      .callFunction({
        name: 'contribution',
        data: { action: 'detail', id }
      })
      .then((res) => {
        if (!res.result?.success || !res.result?.data) {
          throw new Error(res.result?.error || '记录不存在')
        }
        const data = res.result.data
        const record: DetailRecord = {
          id: data._id || id,
          title: data.title || '未命名投稿',
          name: data.name || '',
          gradeClass: data.gradeClass || '',
          phone: data.phone || '',
          description: data.description || '',
          files: Array.isArray(data.files) ? data.files : [],
          status: data.status || 'pending',
          reviewerRemark: data.reviewerRemark || '',
          createdAt: this.formatDate(data.createdAt),
          specialArticleId: data.specialArticleId || ''
        }
        
        // 如果是专稿投稿，获取专稿信息
        if (record.specialArticleId) {
          this.fetchSpecialArticle(record.specialArticleId).then((article) => {
            record.specialArticle = article
            this.setData({
              record,
              statusText: this.getStatusText(record.status),
              loading: false
            })
          }).catch(() => {
            this.setData({
              record,
              statusText: this.getStatusText(record.status),
              loading: false
            })
          })
        } else {
          this.setData({
            record,
            statusText: this.getStatusText(record.status),
            loading: false
          })
        }
      })
      .catch((error: Error) => {
        console.error('fetch contribution detail failed', error)
        wx.showToast({ title: error.message || '加载失败', icon: 'none' })
        this.setData({ loading: false })
      })
  },

  formatDate(time: any) {
    if (typeof time === 'number') {
      const date = new Date(time)
      return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
    }
    if (time && typeof time.toDate === 'function') {
      const date = time.toDate()
      return `${date.getFullYear()}-${(`${date.getMonth() + 1}`).padStart(2, '0')}-${(`${date.getDate()}`).padStart(2, '0')}`
    }
    return ''
  },

  getStatusText(status: string) {
    switch (status) {
      case 'approved':
        return '已通过'
      case 'rejected':
        return '未通过'
      case 'pending':
        return '已提交'
      default:
        return '待处理'
    }
  },

  async fetchSpecialArticle(id: string): Promise<DetailRecord['specialArticle'] | null> {
    try {
      const res = await wx.cloud.callFunction({
        name: 'specialArticle',
        data: { action: 'detail', id }
      })
      if (res.result?.success && res.result?.data) {
        return {
          title: res.result.data.title || '',
          summary: res.result.data.summary || '',
          endDate: res.result.data.endDate || '',
          cover: res.result.data.cover
        }
      }
      return null
    } catch (error) {
      console.error('fetch special article failed', error)
      return null
    }
  },

  async onPreviewFile(e: WechatMiniprogram.BaseEvent) {
    const index = e.currentTarget?.dataset?.index
    const file = this.data.record.files?.[index]
    if (index === undefined || !file) {
      wx.showToast({ title: '文件不存在', icon: 'none' })
      return
    }

    const fileType = this.getFileType(file)

    wx.showLoading({ title: '预览中...', mask: true })
    try {
      if (fileType === 'image') {
        const url = await this.ensurePreviewUrl(file)
        if (!url) throw new Error('无法获取文件地址')
        wx.previewImage({ urls: [url], current: url })
        return
      }

      if (fileType === 'video') {
        const url = await this.ensurePreviewUrl(file)
        if (!url) throw new Error('无法获取文件地址')
        wx.previewMedia({
          sources: [{ url, type: 'video', poster: file.poster || '' }]
        })
        return
      }

      const filePath = await this.downloadFile(file)
      if (!filePath) {
        throw new Error('文件暂不可预览')
      }

      wx.openDocument({ filePath, showMenu: true, fail: () => wx.showToast({ title: '无法打开文件', icon: 'none' }) })
    } catch (error) {
      wx.showToast({ title: (error as Error).message || '预览失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  async ensurePreviewUrl(file: any): Promise<string> {
    const directUrl = file.tempUrl || file.url || ''
    if (directUrl && /^https?:\/\//.test(directUrl)) {
      return directUrl
    }
    const fileID = this.getFileId(file)
    if (fileID) {
      try {
        const res = await wx.cloud.getTempFileURL({ fileList: [fileID] })
        return res.fileList?.[0]?.tempFileURL || ''
      } catch (error) {
        console.warn('getTempFileURL failed', error)
      }
    }
    if (directUrl && directUrl.startsWith('cloud://')) {
      try {
        const res = await wx.cloud.getTempFileURL({ fileList: [directUrl] })
        return res.fileList?.[0]?.tempFileURL || ''
      } catch (error) {
        console.warn('getTempFileURL by directUrl failed', error)
      }
    }
    return directUrl
  },

  async downloadFile(file: any): Promise<string> {
    const tempUrl = await this.ensurePreviewUrl(file)
    if (tempUrl) {
      try {
        const res = await wx.downloadFile({ url: tempUrl })
        if (res.statusCode === 200) {
          return res.tempFilePath
        }
      } catch (error) {
        console.warn('download temp url failed', error)
      }
    }

    const fileID = this.getFileId(file)
    if (fileID) {
      try {
        const res = await wx.cloud.downloadFile({ fileID })
        return res.tempFilePath
      } catch (error) {
        console.warn('download fileID failed', error)
      }
    }

    return ''
  },

  getFileId(file: any) {
    const fileID = file.fileID || file.fileid
    if (fileID) return fileID
    const url = file.url || ''
    if (url.startsWith('cloud://')) {
      return url
    }
    return ''
  },

  getFileType(file: any) {
    if (file.type) return file.type
    const name = (file.name || file.fileName || '').toLowerCase()
    const ext = name.split('.').pop() || ''
    if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(ext)) {
      return 'image'
    }
    if (['mp4', 'mov', 'm4v', 'avi', 'mkv'].includes(ext)) {
      return 'video'
    }
    if (['mp3', 'wav', 'aac', 'm4a', 'flac'].includes(ext)) {
      return 'audio'
    }
    return 'file'
  }
})

export {}


