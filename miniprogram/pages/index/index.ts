import Toast from 'tdesign-miniprogram/toast/index'

Page({
  data: {
    noticeBar: {
      content: '🔥 本周热门活动持续上新，提前预约更安心'
    },
    currentBanner: 0,
    bannerList: [
      {
        id: 'event-001',
        title: 'AI 创新大会 · 深圳站',
        subTitle: '技术趋势解读 · 实战工作坊',
        cover: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1080&q=80'
      },
      {
        id: 'event-002',
        title: '校园公开课 · UX 体验分享',
        subTitle: '走进头部设计团队的真实项目',
        cover: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1080&q=80'
      },
      {
        id: 'event-003',
        title: '志愿者公益营 · 城市巡回计划',
        subTitle: '与我们一起守护城市温度',
        cover: 'https://images.unsplash.com/photo-1545239351-1141bd82e8a6?auto=format&fit=crop&w=1080&q=80'
      }
    ],
    bannerImages: [
      'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1080&q=80',
      'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1080&q=80',
      'https://images.unsplash.com/photo-1545239351-1141bd82e8a6?auto=format&fit=crop&w=1080&q=80'
    ],
    swiperNavigation: {
      type: 'dots-bar'
    },
    loading: {
      banners: false
    },
    skeleton: {
      banner: [{ type: 'rect', width: '750rpx', height: '160rpx', margin: '0rpx' }]
    },
    quickEntries: [
      { text: '活动动态', icon: 'notification', url: '' },
      { text: '云投稿', icon: 'edit-1', url: '/pages/contribution/menu/index' },
      { text: '云预约', icon: 'calendar-1', url: '/pages/reservation/portal/index' },
      { text: '云管理', icon: 'add-circle', url: '/pages/management/index' },
      { text: '个人中心', icon: 'user', url: '/pages/profile/index' }
    ],
    specialArticles: [] as any[],
    specialLoading: true,
    records: [] as any[],
    recordsLoading: true,
    scrollTop: 0,
    isAdmin: false,
    pendingAdminUrl: '',
    adminDialogVisible: false,
    adminSubmitting: false,
    adminForm: {
      account: '',
      password: ''
    },
    adminError: '',
    activeNav: 'home',
    isShareMode: false
  },

  onLoad(options) {
    this.detectShareMode(options)
    this.checkAdminStatus()
    this.fetchPublisherRecords()
    this.fetchSpecialArticles()
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    })
  },

  onShow() {
    this.checkAdminStatus()
    this.fetchPublisherRecords()
    this.fetchSpecialArticles()
  },

  detectShareMode(options?: Record<string, any>) {
    const launchOptions = wx.getLaunchOptionsSync?.()
    const sceneFromLaunch = launchOptions?.scene
    const sceneFromOptions = options?.scene ? Number(options.scene) : undefined
    const isShareMode = sceneFromLaunch === 1154 || sceneFromOptions === 1154
    this.setData({ isShareMode })
  },

  async checkAdminStatus() {
      try {
        const res = await wx.cloud.callFunction({
          name: 'admin',
          data: { action: 'status' }
        })
        if (!res.result?.success) {
          return
        }
        const role = res.result.data?.role
        const isAdmin = role === 'admin'
        if (isAdmin !== this.data.isAdmin) {
          this.setData({ isAdmin })
        }
      } catch (error) {
        console.warn('checkAdminStatus error', error)
      }
    },

  fetchPublisherRecords() {
      this.setData({ recordsLoading: true })
      wx.cloud
        .callFunction({
          name: 'publisher',
          data: { action: 'list' }
        })
        .then(async (res) => {
          if (!res.result?.success) {
            throw new Error(res.result?.error || '数据加载失败')
          }
          const rawRecords = Array.isArray(res.result.data) ? res.result.data : []
          const normalized = rawRecords.map((item: any) => {
            const images = Array.isArray(item.images) ? item.images : []
            const cover = images.length ? images[0] : null
            const rawCoverFileID = typeof cover?.fileID === 'string' ? cover.fileID : ''
            const rawCoverUrl = typeof cover?.url === 'string' ? cover.url : ''
            const isHttpUrl = /^https?:\/\//.test(rawCoverUrl)
            const coverFileID = rawCoverFileID || (!isHttpUrl && rawCoverUrl.startsWith('cloud://') ? rawCoverUrl : '')
            const coverUrl = isHttpUrl ? rawCoverUrl : ''
            return {
              ...item,
              images,
              coverFileID,
              coverUrl,
              location: item.location || '',
              remaining: typeof item.remaining === 'number' ? item.remaining : null,
              quota: item.quota || 0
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
              console.warn('getTempFileURL failed', error)
            }
          }

          const records = normalized.map((item) => ({
            ...item,
            coverUrl:
              item.coverUrl ||
              (item.coverFileID && tempMap[item.coverFileID]
                ? tempMap[item.coverFileID]
                : item.coverUrl)
          }))

          this.setData({ records, recordsLoading: false })
        })
        .catch((error) => {
          this.setData({ recordsLoading: false })
          Toast({ context: this, selector: '#t-toast', icon: 'error', message: error.message || '数据加载失败' })
        })
    },

  async fetchSpecialArticles() {
      this.setData({ specialLoading: true })
      try {
        const res = await wx.cloud.callFunction({
          name: 'specialArticle',
          data: { action: 'list' }
        })
        if (!res.result?.success) {
          throw new Error(res.result?.error || '活动专稿加载失败')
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

        const specialArticles = normalized.map((item) => ({
          ...item,
          coverUrl:
            item.coverUrl ||
            (item.coverFileID && tempMap[item.coverFileID]
              ? tempMap[item.coverFileID]
              : item.coverUrl)
        }))

        this.setData({ specialArticles, specialLoading: false })
      } catch (error: any) {
        this.setData({ specialLoading: false })
        Toast({
          context: this,
          selector: '#t-toast',
          icon: 'error',
          message: error?.message || '活动专稿加载失败'
        })
      }
    },

  onBannerChange(e: WechatMiniprogram.CustomEvent<{ current: number }>) {
      this.setData({ currentBanner: e.detail.current })
    },

  onSpecialContribute(e: WechatMiniprogram.TouchEvent) {
    if (!this.ensureFullExperience()) {
      return
    }
      const dataset = e.currentTarget.dataset as { id?: string; title?: string; summary?: string }
      const id = dataset?.id
      const title = dataset?.title || ''
      const summary = dataset?.summary || ''
      if (!id) {
        Toast({
          context: this,
          selector: '#t-toast',
          icon: 'error',
          message: '专稿ID缺失'
        })
        return
      }
      // 手动构建查询字符串（微信小程序不支持 URLSearchParams）
      const encodeURI = (str: string) => encodeURIComponent(str)
      const params = [
        `specialArticleId=${encodeURI(id)}`,
        `title=${encodeURI(title)}`,
        `summary=${encodeURI(summary)}`
      ].join('&')
      wx.navigateTo({
        url: `/pages/contribution/index?${params}`
      })
    },

  onReserveTap(e: WechatMiniprogram.TouchEvent) {
    if (!this.ensureFullExperience()) {
      return
    }
      wx.navigateTo({ url: '/pages/reservation/portal/index' })
    },

  onQuickNavigate(e: WechatMiniprogram.TouchEvent) {
    if (!this.ensureFullExperience()) {
      return
    }
      const { url } = e.currentTarget.dataset
      if (!url) return
      if (url === '/pages/publisher/index' || url === '/pages/management/index') {
        this.handleAdminNavigate(url)
        return
      }
      wx.navigateTo({ url })
    },

  onScroll(e: WechatMiniprogram.ScrollViewScroll) {
      this.setData({ scrollTop: e.detail.scrollTop })
    },

  handleAdminNavigate(url: string) {
    if (!this.ensureFullExperience()) {
      return
    }
      this.setData({ pendingAdminUrl: url })
      if (this.data.isAdmin) {
        this.setData({ pendingAdminUrl: '' })
        Toast({ context: this, selector: '#t-toast', icon: 'success', message: '欢迎管理员' })
        wx.navigateTo({ url })
        return
      }
      this.resetAdminForm()
      this.setData({ adminDialogVisible: true })
    },

  resetAdminForm() {
      this.setData({
        'adminForm.account': '',
        'adminForm.password': '',
        adminError: '',
        adminSubmitting: false
      })
    },

  onAdminFieldInput(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
      const field = e.currentTarget.dataset.field as 'account' | 'password'
      if (!field) return
      this.setData({
        [`adminForm.${field}`]: e.detail.value,
        ...(this.data.adminError ? { adminError: '' } : {})
      })
    },

  onAdminFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
      const field = e.currentTarget.dataset.field as 'account' | 'password'
      if (!field) return
      this.setData({
        [`adminForm.${field}`]: e.detail.value,
        ...(this.data.adminError ? { adminError: '' } : {})
      })
    },

  onAdminDialogCancel() {
      this.resetAdminForm()
      this.setData({ adminDialogVisible: false, pendingAdminUrl: '' })
    },

  onAdminDialogConfirm() {
      const { account, password } = this.data.adminForm
      if (!account || !password) {
        this.setData({ adminError: '请输入管理员账号和密码' })
        return
      }
      this.setData({ adminSubmitting: true, adminError: '' })
      wx.cloud
        .callFunction({
          name: 'admin',
          data: {
            action: 'verify',
            payload: { account, password }
          }
        })
        .then((res) => {
          if (!res.result?.success) {
            throw new Error(res.result?.error || '管理员身份校验失败')
          }
          const targetUrl = this.data.pendingAdminUrl || '/pages/publisher/index'
          this.setData({
            isAdmin: true,
            adminDialogVisible: false,
            adminSubmitting: false,
            pendingAdminUrl: ''
          })
          this.resetAdminForm()
          this.checkAdminStatus()
          Toast({ context: this, selector: '#t-toast', icon: 'success', message: '欢迎管理员' })
          wx.navigateTo({ url: targetUrl })
        })
        .catch((error: Error) => {
          console.warn('admin verify failed', error)
          const toastMessage =
            error.message === '管理员账号或密码错误' ? '您不是管理员无法操作' : error.message || '管理员身份校验失败'
          this.setData({
            adminSubmitting: false,
            adminError: error.message === '管理员账号或密码错误' ? '管理员账号或密码错误' : error.message || ''
          })
          Toast({
            context: this,
            selector: '#t-toast',
            icon: 'error',
            message: toastMessage
          })
        })
    },

  onNavTap(e: WechatMiniprogram.TouchEvent) {
    if (!this.ensureFullExperience()) {
      return
    }
      const { key } = e.currentTarget.dataset as { key?: string }
      if (!key) return

      if (key !== this.data.activeNav) {
        this.setData({ activeNav: key })
      }

      const navMap: Record<string, string> = {
        reservation: '/pages/contribution/menu/index',
        contribution: '/pages/contribution/menu/index',
        profile: '/pages/profile/index'
      }

      const target = navMap[key]
      if (target) {
        wx.navigateTo({ url: target })
      }
    },

  ensureFullExperience() {
    if (this.data.isShareMode) {
      Toast({
        context: this,
        selector: '#t-toast',
        icon: 'none',
        message: '请点击页面底部的“前往小程序”按钮体验完整服务'
      })
      return false
    }
    return true
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: this.getShareTitle(),
      path: this.getSharePath()
    }
  },

  onShareTimeline() {
    return {
      title: this.getShareTitle(),
      query: this.getShareQuery()
    }
  },

  getShareTitle() {
    return '云投稿 · 云预约'
  },

  getSharePath() {
    return '/pages/index/index'
  },

  getShareQuery() {
    return ''
  }
})
