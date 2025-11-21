import Toast from 'tdesign-miniprogram/toast/index'

const STORE_KEY = 'publisherDraft'

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}

function getToday(): string {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const OTHER_STATUS_META: Record<string, { text: string; theme: 'warning' | 'success' | 'default' }> = {
  pending: { text: '未处理', theme: 'warning' },
  approved: { text: '已确认', theme: 'success' },
  cancelled: { text: '已取消', theme: 'default' },
  verified: { text: '已核销', theme: 'success' }
}

function formatDateTime(date?: string, start?: string, end?: string) {
  const timeRange = start && end ? `${start} - ${end}` : start || end || ''
  if (date && timeRange) {
    return `${date} ${timeRange}`
  }
  return date || timeRange || '时间待定'
}

function formatTimestamp(value?: number) {
  if (!value) return ''
  const date = new Date(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`
}

Page({
  data: {
    activeTab: 'publish',
    records: [] as any[],
    recordsLoading: true,
    otherReservations: [] as Array<{
      id: string
      title: string
      statusText: string
      statusTheme: 'warning' | 'success' | 'default'
      datetime: string
      name: string
      phone: string
      type: 'daily' | 'emergency'
      code: string
      createdAtDisplay: string
      createdAtValue: number
      status: 'pending' | 'approved' | 'cancelled' | 'verified'
    }>,
    otherLoading: false,
    deletingOtherId: '',
    handlingOtherId: '',
    form: {
      title: '',
      description: '',
      location: '',
      date: '',
      startTime: '',
      endTime: '',
      quota: 20,
      images: [] as any[]
    },
    uploadFiles: [] as WechatMiniprogram.UploadFile[],
    uploadMediaType: ['image', 'video', 'file'],
    uploadMax: 6,
    submitting: false,
    datePickerVisible: false,
    startPickerVisible: false,
    endPickerVisible: false,
    datePickerValue: '' as string | string[],
    startPickerValue: ['09', '00'] as string[],
    endPickerValue: ['18', '00'] as string[],
    hourOptions: Array.from({ length: 24 }).map((_, i) => ({ label: pad(i), value: pad(i) })),
    minuteOptions: Array.from({ length: 60 }).map((_, i) => ({ label: pad(i), value: pad(i) }))
  },

  onLoad() {
    this.loadDraft()
    if (!this.data.form.date) {
      this.setData({ 'form.date': getToday() })
    }
    this.fetchRecords()
  },

  onTabChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const value = e.detail.value
    this.setData({ activeTab: value })
    if (value === 'manage') {
      this.fetchRecords()
    } else if (value === 'others') {
      if (!this.data.otherReservations.length) {
        this.fetchOtherReservations()
      }
    }
  },

  fetchOtherReservations() {
    this.setData({ otherLoading: true })
    wx.cloud
      .callFunction({
        name: 'reservation',
        data: { action: 'list' }
      })
      .then((res) => {
        const rawList = Array.isArray(res.result?.data) ? res.result?.data : []
        const filtered = rawList
          .filter((item) => item.type === 'daily' || item.type === 'emergency')
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        const mapped = filtered.map((item: any) => {
          const statusMeta = OTHER_STATUS_META[item.status] || OTHER_STATUS_META.pending
          return {
            id: item._id,
            title: item.matter || item.publisherTitle || '未命名预约',
            statusText: statusMeta.text,
            statusTheme: statusMeta.theme,
            datetime: formatDateTime(item.publisherDate, item.publisherStartTime, item.publisherEndTime),
            name: item.name || '匿名',
            phone: item.phone || '',
            type: item.type,
            code: item.code || '',
            createdAtDisplay: formatTimestamp(item.createdAt),
            createdAtValue: item.createdAt || 0,
            status: (item.status as 'pending' | 'approved' | 'cancelled' | 'verified') || 'pending'
          }
        })
        this.setData({ otherReservations: mapped, otherLoading: false })
      })
      .catch((error) => {
        this.setData({ otherLoading: false })
        Toast({ context: this, selector: '#publisher-toast', icon: 'error', message: error.message || '数据加载失败' })
      })
  },

  onOtherDelete(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset || {}
    if (!id || this.data.deletingOtherId) return
    wx.showModal({
      title: '删除记录',
      content: '确定要删除该预约记录吗？此操作不可恢复。',
      confirmText: '删除',
      confirmColor: '#E34D59',
      success: (res) => {
        if (res.confirm) {
          this.doDeleteOther(id)
        }
      }
    })
  },

  doDeleteOther(id: string) {
    this.setData({ deletingOtherId: id })
    wx.cloud
      .callFunction({
        name: 'reservation',
        data: {
          action: 'remove',
          reservationId: id
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '删除失败')
        }
        Toast({ context: this, selector: '#publisher-toast', icon: 'success', message: '记录已删除' })
        const nextList = this.data.otherReservations.filter((item) => item.id !== id)
        this.setData({ otherReservations: nextList })
      })
      .catch((error) => {
        Toast({
          context: this,
          selector: '#publisher-toast',
          icon: 'error',
          message: error.message || '删除失败，请稍后再试'
        })
      })
      .finally(() => {
        this.setData({ deletingOtherId: '' })
      })
  },

  onOtherHandled(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset || {}
    if (!id || this.data.handlingOtherId) return
    this.setData({ handlingOtherId: id })
    wx.cloud
      .callFunction({
        name: 'reservation',
        data: {
          action: 'updateStatus',
          reservationId: id,
          status: 'approved'
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '操作失败')
        }
        Toast({ context: this, selector: '#publisher-toast', icon: 'success', message: '已标记为已处理' })
        const updated = this.data.otherReservations.map((item) => {
          if (item.id === id) {
            return {
              ...item,
              status: 'approved',
              statusText: OTHER_STATUS_META.approved.text,
              statusTheme: OTHER_STATUS_META.approved.theme
            }
          }
          return item
        })
        this.setData({ otherReservations: updated })
      })
      .catch((error) => {
        Toast({
          context: this,
          selector: '#publisher-toast',
          icon: 'error',
          message: error.message || '操作失败，请稍后再试'
        })
      })
      .finally(() => {
        this.setData({ handlingOtherId: '' })
      })
  },

  fetchRecords() {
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
        Toast({ context: this, selector: '#publisher-toast', icon: 'error', message: error.message || '数据加载失败' })
      })
  },

  onRecordTap(e: WechatMiniprogram.TouchEvent) {
    const { id, title } = e.currentTarget.dataset || {}
    if (!id) return
    const params = [`publisherId=${id}`]
    if (title) {
      params.push(`title=${encodeURIComponent(title)}`)
    }
    wx.navigateTo({
      url: `/pages/reservation/list/index?${params.join('&')}`
    })
  },

  onDeleteRecord(e: WechatMiniprogram.TouchEvent) {
    const dataset = e.currentTarget.dataset
    const id = dataset.id
    if (!id) return

    // 先查询是否有相关的预约记录
    const record = this.data.records.find(r => r._id === id)
    const hasReservations = record && (record.remaining !== null && record.remaining < record.quota)
    
    let content = '确定要删除这条预约记录吗？删除后无法恢复。'
    if (hasReservations) {
      content = '确定要强制删除这条预约记录吗？删除后将同时删除所有相关的用户预约记录，且无法恢复。'
    }

    wx.showModal({
      title: '确认删除',
      content,
      confirmText: '强制删除',
      confirmColor: '#e34d59',
      success: (res) => {
        if (res.confirm) {
          this.deleteRecord(id)
        }
      }
    })
  },

  deleteRecord(id: string) {
    wx.showLoading({ title: '正在删除...', mask: true })
    wx.cloud
      .callFunction({
        name: 'publisher',
        data: {
          action: 'delete',
          id
        }
      })
      .then((res) => {
        wx.hideLoading()
        if (!res.result?.success) {
          throw new Error(res.result?.error || '删除失败')
        }
        const deletedReservations = res.result.data?.deletedReservations || 0
        let message = '删除成功'
        if (deletedReservations > 0) {
          message = `删除成功，已同时删除 ${deletedReservations} 条相关预约记录`
        }
        Toast({ 
          context: this, 
          selector: '#publisher-toast', 
          icon: 'success',
          message,
          duration: 2500
        })
        this.fetchRecords()
      })
      .catch((error) => {
        wx.hideLoading()
        Toast({
          context: this,
          selector: '#publisher-toast',
          icon: 'error',
          message: error.message || '删除失败，请稍后重试'
        })
      })
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  onFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as keyof typeof this.data.form
    if (!field) return
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  showDatePicker() {
    this.setData({ datePickerVisible: true, datePickerValue: this.data.form.date || getToday() })
  },

  hideDatePicker() {
    this.setData({ datePickerVisible: false })
  },

  onDateConfirm(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ 'form.date': e.detail.value, datePickerVisible: false })
  },

  showStartPicker() {
    const value = this.data.form.startTime ? this.data.form.startTime.split(':') : ['09', '00']
    this.setData({ startPickerVisible: true, startPickerValue: value })
  },

  hideStartPicker() {
    this.setData({ startPickerVisible: false })
  },

  onStartPickerChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    const [hour, minute] = e.detail.value
    this.setData({
      startPickerValue: e.detail.value,
      startPickerVisible: false,
      'form.startTime': `${hour}:${minute}`
    })
  },

  showEndPicker() {
    const value = this.data.form.endTime ? this.data.form.endTime.split(':') : ['18', '00']
    this.setData({ endPickerVisible: true, endPickerValue: value })
  },

  hideEndPicker() {
    this.setData({ endPickerVisible: false })
  },

  onEndPickerChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    const [hour, minute] = e.detail.value
    this.setData({
      endPickerValue: e.detail.value,
      endPickerVisible: false,
      'form.endTime': `${hour}:${minute}`
    })
  },

  onQuotaChange(e: WechatMiniprogram.CustomEvent<{ value: number }>) {
    this.setData({ 'form.quota': e.detail.value })
  },

  async onUploadSuccess(e: WechatMiniprogram.CustomEvent<{ files: WechatMiniprogram.UploadFile[] }>) {
    const files = e.detail.files || []
    const metadata: any[] = []

    for (const item of files) {
      let fileID = item.fileID || item.response?.fileID || ''
      let url = fileID || item.url || item.tempFilePath
      if (!fileID && (item.tempFilePath || item.url)) {
        try {
          const extMatch = (item.name || '').match(/\.[^.]+$/)
          const ext = extMatch ? extMatch[0] : ''
          const res = await wx.cloud.uploadFile({
            cloudPath: `publisher/${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`,
            filePath: item.tempFilePath || item.url!
          })
          fileID = res.fileID
          url = res.fileID
          item.fileID = res.fileID
        } catch (error) {
          console.error('upload material failed', error)
        }
      }
      metadata.push({
        name: item.name || '',
        fileID,
        size: item.size || 0,
        url,
        type: item.type || 'file'
      })
    }

    this.setData({ uploadFiles: files, 'form.images': metadata })
  },

  onUploadRemove(e: WechatMiniprogram.CustomEvent<{ index: number }>) {
    const index = e.detail.index
    const fileId = this.data.form.images[index]?.fileID
    const files = [...this.data.uploadFiles]
    const metas = [...this.data.form.images]
    files.splice(index, 1)
    metas.splice(index, 1)
    this.setData({ uploadFiles: files, 'form.images': metas })
    if (fileId) {
      wx.cloud.deleteFile({ fileList: [fileId] }).catch(console.warn)
    }
  },

  onReset() {
    this.setData({
      form: {
        title: '',
        description: '',
        location: '',
        date: '',
        startTime: '',
        endTime: '',
        quota: 20,
        images: []
      },
      uploadFiles: []
    })
    wx.removeStorageSync(STORE_KEY)
  },

  onSaveDraft() {
    const draft = {
      form: this.data.form,
      uploadFiles: this.data.uploadFiles
    }
    wx.setStorageSync(STORE_KEY, draft)
  },

  loadDraft() {
    try {
      const draft = wx.getStorageSync(STORE_KEY)
      if (draft && draft.form) {
        const startValue = draft.form.startTime ? draft.form.startTime.split(':') : this.data.startPickerValue
        const endValue = draft.form.endTime ? draft.form.endTime.split(':') : this.data.endPickerValue
        this.setData({
          form: { ...this.data.form, ...draft.form },
          uploadFiles: draft.uploadFiles || [],
          startPickerValue: startValue,
          endPickerValue: endValue
        })
      }
    } catch (error) {
      console.warn('load publisher draft error', error)
    }
  },

  onSubmit() {
    const { title, description, location, date, startTime, endTime, quota, images } = this.data.form
    if (!title.trim()) {
      Toast({ context: this, selector: '#publisher-toast', message: '请填写预约事项' })
      return
    }
    if (!location.trim()) {
      Toast({ context: this, selector: '#publisher-toast', message: '请填写活动地点' })
      return
    }
    if (!date) {
      Toast({ context: this, selector: '#publisher-toast', message: '请选择预约日期' })
      return
    }
    if (!startTime) {
      Toast({ context: this, selector: '#publisher-toast', message: '请选择开始时间' })
      return
    }
    if (!endTime) {
      Toast({ context: this, selector: '#publisher-toast', message: '请选择结束时间' })
      return
    }
    if (images.length === 0) {
      Toast({ context: this, selector: '#publisher-toast', message: '请至少上传一张素材图片' })
      return
    }

    this.setData({ submitting: true })
    wx.cloud
      .callFunction({
        name: 'publisher',
        data: {
          action: 'create',
          payload: {
            title,
            description,
            location,
            date,
            startTime,
            endTime,
            quota,
            images
          }
        }
      })
      .then((res) => {
        if (!res.result?.success) {
          throw new Error(res.result?.error || '发布失败')
        }
        wx.removeStorageSync(STORE_KEY)
        Toast({ context: this, selector: '#publisher-toast', message: '发布成功', duration: 2000 })
        this.fetchRecords()
        // 切换到预约管理标签页
        this.setData({ activeTab: 'manage' })
      })
      .catch((error) => {
        Toast({
          context: this,
          selector: '#publisher-toast',
          icon: 'error',
          message: error.message || '发布失败，请稍后重试'
        })
      })
      .finally(() => {
        this.setData({ submitting: false })
      })
  }
})
