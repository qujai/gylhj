import Toast from 'tdesign-miniprogram/toast/index'

interface TimeSlot {
  id: string
  start: string
  end: string
  quota: number
  enabled: boolean
}

interface DayConfig {
  date: string
  enabled: boolean
  timeSlots: TimeSlot[]
}

Page({
  data: {
    loading: false,
    saving: false,
    selectedDate: '',
    weekDates: [] as Array<{ date: string; day: string; label: string; enabled: boolean }>,
    selectedDateIndex: -1,
    // 日期配置
    dateConfigs: {} as Record<string, DayConfig>,
    // 当前选中日期的时段列表
    currentTimeSlots: [] as TimeSlot[],
    // 默认时段模板
    defaultTimeSlots: [
      { id: '1', start: '9:00', end: '10:00', quota: 2, enabled: true },
      { id: '2', start: '10:05', end: '10:20', quota: 2, enabled: true },
      { id: '3', start: '10:30', end: '11:30', quota: 2, enabled: true },
      { id: '4', start: '12:30', end: '13:30', quota: 2, enabled: true },
      { id: '5', start: '14:00', end: '15:00', quota: 2, enabled: true },
      { id: '6', start: '15:05', end: '15:30', quota: 2, enabled: true },
      { id: '7', start: '15:35', end: '15:50', quota: 2, enabled: true },
      { id: '8', start: '16:00', end: '17:00', quota: 2, enabled: true }
    ] as TimeSlot[]
  },

  onLoad() {
    this.initWeekDates()
    this.loadSettings()
  },

  onShow() {
    // 页面显示时检查是否需要更新日期
    this.refreshWeekDatesIfNeeded()
  },

  // 格式化日期为 YYYY-MM-DD
  formatDate(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  // 初始化一周的日期
  initWeekDates() {
    const today = new Date()
    this.initWeekDatesWithBaseDate(today)
  },

  // 基于指定日期初始化一周的日期
  initWeekDatesWithBaseDate(baseDate: Date) {
    const weekDates: Array<{ date: string; day: string; label: string; enabled: boolean }> = []
    const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    
    for (let i = -3; i <= 3; i++) {
      const date = new Date(baseDate)
      date.setDate(baseDate.getDate() + i)
      const dateStr = this.formatDate(date)
      const dayIndex = date.getDay() === 0 ? 6 : date.getDay() - 1
      
      weekDates.push({
        date: dateStr,
        day: weekDays[dayIndex],
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        enabled: false // 默认未启用，从数据库加载后会更新
      })
    }
    
    // 找到当前日期的索引
    const today = new Date()
    const todayStr = this.formatDate(today)
    let selectedIndex = weekDates.findIndex(d => d.date === todayStr)
    if (selectedIndex === -1) {
      // 如果当前日期不在这一周，选择最接近的日期
      selectedIndex = weekDates.findIndex(d => d.date >= todayStr) || 0
    }
    
    this.setData({ 
      weekDates,
      selectedDateIndex: selectedIndex,
      selectedDate: weekDates[selectedIndex].date
    })
    
    // 加载当前日期的配置
    this.loadDateConfig(weekDates[selectedIndex].date)
  },

  // 检查并刷新日期（如果需要）
  refreshWeekDatesIfNeeded() {
    const today = new Date()
    const todayStr = this.formatDate(today)
    const weekDates = this.data.weekDates
    
    // 检查当前日期是否在显示的日期范围内
    const todayInRange = weekDates.some(d => d.date === todayStr)
    
    // 如果当前日期不在范围内，或者已经过了显示的日期范围，则更新
    if (!todayInRange) {
      const firstDate = weekDates[0]?.date
      const lastDate = weekDates[weekDates.length - 1]?.date
      
      // 如果当前日期不在范围内，重新初始化
      if (firstDate && lastDate && (todayStr < firstDate || todayStr > lastDate)) {
        const currentSelectedDate = this.data.selectedDate
        this.initWeekDatesWithBaseDate(today)
        
        // 如果之前选中的日期还在新的一周内，保持选中
        const newWeekDates = this.data.weekDates
        const stillInRange = newWeekDates.findIndex(d => d.date === currentSelectedDate)
        if (stillInRange >= 0) {
          this.setData({
            selectedDateIndex: stillInRange,
            selectedDate: currentSelectedDate
          })
          this.loadDateConfig(currentSelectedDate)
        }
        
        // 重新加载配置以更新启用状态
        this.loadSettings()
      }
    }
  },

  // 选择日期
  onDateTap(e: WechatMiniprogram.TouchEvent) {
    const index = e.currentTarget.dataset.index
    const date = this.data.weekDates[index]
    if (!date) return
    
    this.setData({ 
      selectedDateIndex: index,
      selectedDate: date.date
    })
    this.loadDateConfig(date.date)
  },

  // 加载日期配置
  loadDateConfig(dateStr: string) {
    const config = this.data.dateConfigs[dateStr]
    if (config && config.timeSlots && config.timeSlots.length > 0) {
      // 使用已保存的配置
      this.setData({ currentTimeSlots: config.timeSlots })
      // 更新日期启用状态
      const weekDates = this.data.weekDates.map(d => {
        if (d.date === dateStr) {
          return { ...d, enabled: config.enabled }
        }
        return d
      })
      this.setData({ weekDates })
    } else {
      // 使用默认配置
      this.setData({ 
        currentTimeSlots: JSON.parse(JSON.stringify(this.data.defaultTimeSlots))
      })
    }
  },

  // 切换日期启用状态
  onDateEnabledChange(e: WechatMiniprogram.CustomEvent<{ value: boolean }>) {
    const enabled = e.detail.value
    const dateStr = this.data.selectedDate
    const selectedIndex = this.data.selectedDateIndex
    
    if (!dateStr || selectedIndex < 0) return
    
    // 更新日期配置
    if (!this.data.dateConfigs[dateStr]) {
      this.data.dateConfigs[dateStr] = {
        date: dateStr,
        enabled: false,
        timeSlots: this.data.currentTimeSlots.length > 0 
          ? JSON.parse(JSON.stringify(this.data.currentTimeSlots))
          : []
      }
    }
    this.data.dateConfigs[dateStr].enabled = enabled
    
    // 更新UI
    const weekDates = [...this.data.weekDates]
    if (weekDates[selectedIndex]) {
      weekDates[selectedIndex] = { ...weekDates[selectedIndex], enabled }
      this.setData({ weekDates })
    }
    
    // 如果启用了日期但还没有时间段配置，加载默认配置
    if (enabled && (!this.data.dateConfigs[dateStr].timeSlots || this.data.dateConfigs[dateStr].timeSlots.length === 0)) {
      this.setData({ 
        currentTimeSlots: JSON.parse(JSON.stringify(this.data.defaultTimeSlots))
      })
      this.data.dateConfigs[dateStr].timeSlots = JSON.parse(JSON.stringify(this.data.defaultTimeSlots))
    }
  },

  // 切换时段启用状态
  onTimeSlotEnabledChange(e: WechatMiniprogram.CustomEvent<{ value: boolean }>) {
    const index = e.currentTarget.dataset.index
    const slot = this.data.currentTimeSlots[index]
    if (!slot) return
    
    slot.enabled = e.detail.value
    this.updateTimeSlot(index, slot)
  },

  // 修改时段人数
  onQuotaChange(e: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const index = e.currentTarget.dataset.index
    const value = e.detail.value || 0
    const slot = this.data.currentTimeSlots[index]
    if (!slot) return
    
    slot.quota = Math.max(0, Math.min(100, value))
    this.updateTimeSlot(index, slot)
  },

  // 更新时段配置
  updateTimeSlot(index: number, slot: TimeSlot) {
    const slots = [...this.data.currentTimeSlots]
    slots[index] = slot
    this.setData({ currentTimeSlots: slots })
    
    // 更新到配置中
    const dateStr = this.data.selectedDate
    if (!this.data.dateConfigs[dateStr]) {
      this.data.dateConfigs[dateStr] = {
        date: dateStr,
        enabled: this.data.weekDates.find(d => d.date === dateStr)?.enabled || false,
        timeSlots: []
      }
    }
    this.data.dateConfigs[dateStr].timeSlots = slots
  },

  // 添加新时段
  onAddTimeSlot() {
    const slots = [...this.data.currentTimeSlots]
    const lastSlot = slots[slots.length - 1]
    let newStart = '17:00'
    let newEnd = '18:00'
    
    if (lastSlot) {
      // 基于最后一个时段计算新的时间段
      const [lastStartHour, lastStartMin] = lastSlot.end.split(':').map(Number)
      const newStartMin = lastStartMin + 5
      const newStartHour = lastStartMin + 5 >= 60 ? lastStartHour + 1 : lastStartHour
      newStart = `${String(newStartHour).padStart(2, '0')}:${String(newStartMin % 60).padStart(2, '0')}`
      const newEndMin = newStartMin + 60
      const newEndHour = newEndMin >= 60 ? newStartHour + 1 : newStartHour
      newEnd = `${String(newEndHour % 24).padStart(2, '0')}:${String(newEndMin % 60).padStart(2, '0')}`
    }
    
    const newSlot: TimeSlot = {
      id: `slot_${Date.now()}`,
      start: newStart,
      end: newEnd,
      quota: 2,
      enabled: true
    }
    
    slots.push(newSlot)
    this.setData({ currentTimeSlots: slots })
    
    // 更新到配置中
    const dateStr = this.data.selectedDate
    if (!this.data.dateConfigs[dateStr]) {
      this.data.dateConfigs[dateStr] = {
        date: dateStr,
        enabled: this.data.weekDates.find(d => d.date === dateStr)?.enabled || false,
        timeSlots: []
      }
    }
    this.data.dateConfigs[dateStr].timeSlots = slots
  },

  // 删除时段
  onDeleteTimeSlot(e: WechatMiniprogram.TouchEvent) {
    const index = e.currentTarget.dataset.index
    if (this.data.currentTimeSlots.length <= 1) {
      Toast({
        context: this,
        selector: '#settings-toast',
        icon: 'error',
        message: '至少保留一个时段'
      })
      return
    }
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这个时段吗？',
      success: (res) => {
        if (res.confirm) {
          const slots = [...this.data.currentTimeSlots]
          slots.splice(index, 1)
          this.setData({ currentTimeSlots: slots })
          
          // 更新到配置中
          const dateStr = this.data.selectedDate
          if (this.data.dateConfigs[dateStr]) {
            this.data.dateConfigs[dateStr].timeSlots = slots
          }
        }
      }
    })
  },

  // 加载配置
  async loadSettings() {
    this.setData({ loading: true })
    try {
      const res = await wx.cloud.callFunction({
        name: 'reservation',
        data: {
          action: 'getDailySettings'
        }
      })
      
      if (res.result?.success && res.result.data) {
        const configs = res.result.data || {}
        this.setData({ dateConfigs: configs })
        
        // 更新日期启用状态
        const weekDates = this.data.weekDates.map(d => {
          const config = configs[d.date]
          return {
            ...d,
            enabled: config?.enabled || false
          }
        })
        this.setData({ weekDates })
        
        // 加载当前选中日期的配置
        this.loadDateConfig(this.data.selectedDate)
      }
    } catch (error: any) {
      console.error('加载配置失败:', error)
    } finally {
      this.setData({ loading: false })
    }
  },

  // 保存配置
  async onSave() {
    if (this.data.saving) return
    
    // 先保存当前选中日期的配置
    const dateStr = this.data.selectedDate
    if (dateStr && this.data.currentTimeSlots.length > 0) {
      if (!this.data.dateConfigs[dateStr]) {
        this.data.dateConfigs[dateStr] = {
          date: dateStr,
          enabled: false,
          timeSlots: []
        }
      }
      this.data.dateConfigs[dateStr].timeSlots = JSON.parse(JSON.stringify(this.data.currentTimeSlots))
      this.data.dateConfigs[dateStr].enabled = this.data.weekDates.find(d => d.date === dateStr)?.enabled || false
    }
    
    this.setData({ saving: true })
    try {
      wx.showLoading({ title: '保存中', mask: true })
      
      const res = await wx.cloud.callFunction({
        name: 'reservation',
        data: {
          action: 'saveDailySettings',
          configs: this.data.dateConfigs
        }
      })
      
      if (!res.result?.success) {
        throw new Error(res.result?.error || '保存失败')
      }
      
      wx.hideLoading()
      Toast({
        context: this,
        selector: '#settings-toast',
        icon: 'success',
        message: '配置已保存'
      })
    } catch (error: any) {
      wx.hideLoading()
      Toast({
        context: this,
        selector: '#settings-toast',
        icon: 'error',
        message: error?.message || '保存失败，请稍后重试'
      })
    } finally {
      this.setData({ saving: false })
    }
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  }
})

