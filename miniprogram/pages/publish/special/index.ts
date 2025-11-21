import Toast from 'tdesign-miniprogram/toast/index'

const COVER_PATH_PREFIX = 'special-articles'

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}

function getToday(): string {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

Page({
  data: {
    activeTab: 'publish',
    articles: [] as any[],
    articlesLoading: true,
    contributions: [] as any[],
    contributionsLoading: true,
    form: {
      title: '',
      summary: '',
      endDate: '',
      cover: null as null | {
        name: string
        fileID: string
        size: number
        url: string
      }
    },
    uploadFiles: [] as WechatMiniprogram.UploadFile[],
    submitting: false,
    datePickerVisible: false,
    datePickerValue: '' as string | string[],
    exporting: false,
    exportDialogVisible: false,
    exportDownloadURL: '',
    exportFileName: '',
    exportFileCount: 0,
    exportContributionCount: 0
  },

  onLoad() {
    if (!this.data.form.endDate) {
      this.setData({ 'form.endDate': getToday() })
    }
    this.fetchMyArticles()
  },

  onTabChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const value = e.detail.value
    this.setData({ activeTab: value })
    if (value === 'manage') {
      this.fetchMyArticles()
    } else if (value === 'article') {
      this.fetchContributions()
    }
  },

  fetchMyArticles() {
    this.setData({ articlesLoading: true })
    wx.cloud
      .callFunction({
        name: 'specialArticle',
        data: { action: 'myList' }
      })
      .then(async (res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '数据加载失败')
        }
        const rawList = Array.isArray(res.result.data) ? res.result.data : []
        const normalized = rawList.map((item: any) => {
          const cover = item.cover || {}
          const rawCoverFileID = typeof cover.fileID === 'string' ? cover.fileID : ''
          const rawCoverUrl = typeof cover.url === 'string' ? cover.url : ''
          const isHttpUrl = /^https?:\/\//.test(rawCoverUrl)
          const coverFileID = rawCoverFileID || (!isHttpUrl && rawCoverUrl.startsWith('cloud://') ? rawCoverUrl : '')
          const coverUrl = isHttpUrl ? rawCoverUrl : ''
          return {
            ...item,
            cover,
            coverFileID,
            coverUrl,
            endDate: item.endDate || ''
          }
        })

        const needTempIds = Array.from(
          new Set(
            normalized
              .filter((item) => item.coverFileID && item.coverFileID.startsWith('cloud://'))
              .map((item) => item.coverFileID)
          )
        )

        let tempMap: Record<string, string> = {}
        if (needTempIds.length) {
          try {
            const tempRes = await wx.cloud.getTempFileURL({ fileList: needTempIds })
            tempMap = (tempRes.fileList || []).reduce<Record<string, string>>((acc, cur) => {
              if (cur.fileID && cur.tempFileURL) {
                acc[cur.fileID] = cur.tempFileURL
              }
              return acc
            }, {})
          } catch (error) {
            console.warn('getTempFileURL for special failed', error)
          }
        }

        const articles = normalized.map((item) => ({
          ...item,
          coverUrl:
            item.coverUrl ||
            (item.coverFileID && tempMap[item.coverFileID]
              ? tempMap[item.coverFileID]
              : item.coverUrl)
        }))

        this.setData({ articles, articlesLoading: false })
      })
      .catch((error: any) => {
        this.setData({ articlesLoading: false })
        Toast({
          context: this,
          selector: '#special-toast',
          icon: 'error',
          message: error?.message || '数据加载失败'
        })
      })
  },

  async fetchContributions() {
    this.setData({ contributionsLoading: true })
    try {
      // 获取所有日常投稿记录（type: 'daily'）
      const contributionsRes = await wx.cloud.callFunction({
        name: 'contribution',
        data: {
          action: 'list',
          type: 'daily'
        }
      })
      if (!contributionsRes.result?.success) {
        throw new Error(contributionsRes.result?.error || '获取投稿记录失败')
      }
      const contributions = Array.isArray(contributionsRes.result.data) ? contributionsRes.result.data : []
      // 格式化日期
      const contributionsFormatted = contributions.map((contrib: any) => {
        const createdAt = contrib.createdAt || 0
        const date = new Date(createdAt)
        const formattedDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
        return {
          ...contrib,
          createdAt: formattedDate
        }
      })
      this.setData({ contributions: contributionsFormatted, contributionsLoading: false })
    } catch (error: any) {
      this.setData({ contributionsLoading: false })
      Toast({
        context: this,
        selector: '#special-toast',
        icon: 'error',
        message: error?.message || '数据加载失败'
      })
    }
  },

  onArticleTap(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset as { id?: string; title?: string }
    const id = dataset?.id
    const title = dataset?.title || ''
    if (!id) return
    // 手动构建查询字符串（微信小程序不支持 URLSearchParams）
    const encodeURI = (str: string) => encodeURIComponent(str)
    const params = [`specialArticleId=${encodeURI(id)}`]
    if (title) {
      params.push(`title=${encodeURI(title)}`)
    }
    wx.navigateTo({
      url: `/pages/publish/special/contributions/index?${params.join('&')}`
    })
  },

  onContributionTap(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset as { id?: string }
    const id = dataset?.id
    if (!id) return
    wx.navigateTo({
      url: `/pages/contribution/records/detail/index?id=${id}`
    })
  },

  async onExportAll() {
    if (this.data.contributions.length === 0) {
      Toast({
        context: this,
        selector: '#special-toast',
        icon: 'error',
        message: '没有可导出的投稿记录'
      })
      return
    }
    wx.showModal({
      title: '确认导出',
      content: `即将导出所有日常投稿记录的附件文件，共 ${this.data.contributions.length} 条投稿记录。是否继续？`,
      success: (res) => {
        if (res.confirm) {
          this.doExport()
        }
      }
    })
  },

  async doExport() {
    this.setData({ exporting: true })
    try {
      const res = await wx.cloud.callFunction({
        name: 'contribution',
        data: {
          action: 'exportDaily'
        }
      })
      if (!res.result?.success) {
        throw new Error(res.result?.error || '导出失败')
      }
      const { downloadURL, fileName, fileCount, contributionCount } = res.result.data || {}
      if (!downloadURL) {
        throw new Error('生成下载链接失败')
      }
      this.setData({
        exportDialogVisible: true,
        exportDownloadURL: downloadURL,
        exportFileName: fileName || 'contributions_export.zip',
        exportFileCount: fileCount || 0,
        exportContributionCount: contributionCount || 0,
        exporting: false
      })
    } catch (error: any) {
      this.setData({ exporting: false })
      Toast({
        context: this,
        selector: '#special-toast',
        icon: 'error',
        message: error?.message || '导出失败，请稍后重试'
      })
    }
  },

  onExportDialogClose() {
    this.setData({ exportDialogVisible: false })
  },

  onCopyDownloadLink() {
    const url = this.data.exportDownloadURL
    if (!url) {
      Toast({
        context: this,
        selector: '#special-toast',
        icon: 'error',
        message: '下载链接为空'
      })
      return
    }
    wx.setClipboardData({
      data: url,
      success: () => {
        Toast({
          context: this,
          selector: '#special-toast',
          message: '下载链接已复制到剪贴板'
        })
      },
      fail: () => {
        Toast({
          context: this,
          selector: '#special-toast',
          icon: 'error',
          message: '复制失败'
        })
      }
    })
  },

  onDeleteArticle(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset
    const id = dataset.id
    if (!id) return

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条专稿记录吗？删除后无法恢复。',
      confirmText: '删除',
      confirmColor: '#e34d59',
      success: (res) => {
        if (res.confirm) {
          this.deleteArticle(id)
        }
      }
    })
  },

  deleteArticle(id: string) {
    Toast({ context: this, selector: '#special-toast', message: '正在删除...', duration: 1000 })
    wx.cloud
      .callFunction({
        name: 'specialArticle',
        data: {
          action: 'delete',
          id
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '删除失败')
        }
        Toast({ context: this, selector: '#special-toast', message: '删除成功', duration: 2000 })
        this.fetchMyArticles()
      })
      .catch((error: Error) => {
        Toast({
          context: this,
          selector: '#special-toast',
          icon: 'error',
          message: error.message || '删除失败，请稍后重试'
        })
      })
  },

  onFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as 'title' | 'summary'
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  showDatePicker() {
    this.setData({ datePickerVisible: true, datePickerValue: this.data.form.endDate || getToday() })
  },

  hideDatePicker() {
    this.setData({ datePickerVisible: false })
  },

  onDateConfirm(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ 'form.endDate': e.detail.value, datePickerVisible: false })
  },

  async onUploadSuccess(e: WechatMiniprogram.CustomEvent<{ files: WechatMiniprogram.UploadFile[] }>) {
    const files = e.detail.files || []
    if (!files.length) {
      this.setData({ uploadFiles: [], 'form.cover': null })
      return
    }
    const file = files[0]
    let fileID = file.fileID || ''
    let url = file.url || file.tempFilePath || ''

    if (!fileID && (file.tempFilePath || file.url)) {
      try {
        const extMatch = (file.name || '').match(/\.[^.]+$/)
        const ext = extMatch ? extMatch[0] : ''
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath: `${COVER_PATH_PREFIX}/${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`,
          filePath: file.tempFilePath || file.url!
        })
        fileID = uploadRes.fileID
        url = uploadRes.fileID
        file.fileID = uploadRes.fileID
      } catch (error) {
        console.error('upload cover failed', error)
        Toast({ context: this, selector: '#special-toast', icon: 'error', message: '封面上传失败，请重试' })
        return
      }
    }

    this.setData({
      uploadFiles: [file],
      'form.cover': {
        name: file.name || '',
        fileID,
        size: file.size || 0,
        url
      }
    })
  },

  onUploadRemove() {
    this.setData({ uploadFiles: [], 'form.cover': null })
  },

  validateForm() {
    const { title, summary, endDate, cover } = this.data.form
    if (!title.trim()) {
      Toast({ context: this, selector: '#special-toast', message: '请填写专稿主题' })
      return false
    }
    if (!summary.trim()) {
      Toast({ context: this, selector: '#special-toast', message: '请填写基本信息' })
      return false
    }
    if (!endDate) {
      Toast({ context: this, selector: '#special-toast', message: '请选择结束日期' })
      return false
    }
    if (!cover) {
      Toast({ context: this, selector: '#special-toast', message: '请上传封面' })
      return false
    }
    return true
  },

  onSubmit() {
    if (!this.validateForm()) {
      return
    }
    const { title, summary, endDate, cover } = this.data.form
    
    // 调试：检查提交的数据
    console.log('提交数据:', { title, summary, endDate, cover })
    
    if (!title || !title.trim()) {
      Toast({ context: this, selector: '#special-toast', message: '请填写专稿主题' })
      return
    }
    if (!summary || !summary.trim()) {
      Toast({ context: this, selector: '#special-toast', message: '请填写基本信息' })
      return
    }
    if (!endDate || !endDate.trim()) {
      Toast({ context: this, selector: '#special-toast', message: '请选择结束日期' })
      return
    }
    if (!cover || !cover.fileID) {
      Toast({ context: this, selector: '#special-toast', message: '请上传封面' })
      return
    }
    
    this.setData({ submitting: true })
    wx.cloud
      .callFunction({
        name: 'specialArticle',
        data: {
          action: 'create',
          payload: {
            title: title.trim(),
            summary: summary.trim(),
            endDate: endDate.trim(),
            cover
          }
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '发布失败')
        }
        Toast({ context: this, selector: '#special-toast', message: '发布成功', duration: 2000 })
        this.fetchMyArticles()
        // 切换到专稿管理标签页
        this.setData({ activeTab: 'manage' })
      })
      .catch((error: Error) => {
        Toast({
          context: this,
          selector: '#special-toast',
          icon: 'error',
          message: error.message || '发布失败，请稍后重试'
        })
      })
      .finally(() => {
        this.setData({ submitting: false })
      })
  }
})
