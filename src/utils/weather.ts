export interface WeatherSnapshot {
  cityName: string
  latitude: number
  longitude: number
  temperatureC: number
  windSpeedKmh: number
  weatherCode: number
  conditionLabel: string
  isOutdoorFriendly: boolean
  fetchedAt: number
}

export interface CitySearchResult {
  id: number
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
}

const WEATHER_CACHE_KEY = 'dailyfit_weather_cache_v1'

interface WeatherCodeInfo {
  label: string
  outdoorSafe: boolean
}

function interpretWeatherCode(code: number): WeatherCodeInfo {
  if (code === 0) return { label: '晴朗', outdoorSafe: true }
  if (code === 1 || code === 2) return { label: '晴间多云', outdoorSafe: true }
  if (code === 3) return { label: '阴天', outdoorSafe: true }
  if (code === 45 || code === 48) return { label: '有雾', outdoorSafe: false }
  if (code >= 51 && code <= 57) return { label: '毛毛雨', outdoorSafe: false }
  if (code >= 61 && code <= 67) return { label: '降雨', outdoorSafe: false }
  if (code >= 71 && code <= 77) return { label: '降雪', outdoorSafe: false }
  if (code >= 80 && code <= 82) return { label: '阵雨', outdoorSafe: false }
  if (code >= 85 && code <= 86) return { label: '阵雪', outdoorSafe: false }
  if (code >= 95) return { label: '雷暴', outdoorSafe: false }
  return { label: '多云', outdoorSafe: true }
}

export function loadCachedWeather(): WeatherSnapshot | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WeatherSnapshot
    if (
      typeof parsed.temperatureC !== 'number' ||
      typeof parsed.cityName !== 'string'
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot))
  } catch {
    // 忽略隐私模式下 localStorage 写入失败
  }
}

/** 根据经纬度调用免费免 Key 的 Open-Meteo 实时天气接口 */
export async function fetchWeatherByCoords(
  latitude: number,
  longitude: number,
  cityName: string,
): Promise<WeatherSnapshot> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    latitude,
  )}&longitude=${encodeURIComponent(
    longitude,
  )}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('获取天气信息失败，请稍后重试')
  }

  const json = (await response.json()) as {
    current?: {
      temperature_2m?: number
      weather_code?: number
      wind_speed_10m?: number
    }
  }

  const current = json.current
  if (!current || typeof current.temperature_2m !== 'number') {
    throw new Error('天气接口返回数据异常')
  }

  const temperatureC = Number(current.temperature_2m.toFixed(1))
  const windSpeedKmh = Number((current.wind_speed_10m ?? 0).toFixed(1))
  const weatherCode = current.weather_code ?? 0
  const info = interpretWeatherCode(weatherCode)

  const isTempComfortable = temperatureC >= 0 && temperatureC <= 35
  const isWindComfortable = windSpeedKmh <= 35
  const isOutdoorFriendly =
    info.outdoorSafe && isTempComfortable && isWindComfortable

  const snapshot: WeatherSnapshot = {
    cityName,
    latitude,
    longitude,
    temperatureC,
    windSpeedKmh,
    weatherCode,
    conditionLabel: info.label,
    isOutdoorFriendly,
    fetchedAt: Date.now(),
  }

  saveCachedWeather(snapshot)
  return snapshot
}

/** 使用 Open-Meteo Geocoding API 按城市名搜索候选位置 */
export async function searchCities(query: string): Promise<CitySearchResult[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed,
  )}&count=5&language=zh&format=json`

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('城市搜索失败，请检查网络')
  }

  const json = (await response.json()) as {
    results?: Array<{
      id: number
      name: string
      admin1?: string
      country?: string
      latitude: number
      longitude: number
    }>
  }

  return (json.results ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    admin1: item.admin1,
    country: item.country,
    latitude: item.latitude,
    longitude: item.longitude,
  }))
}

/** 请求浏览器定位 */
export function getBrowserCoordinates(): Promise<{
  latitude: number
  longitude: number
}> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('当前浏览器不支持定位，请手动搜索城市'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        })
      },
      () => {
        reject(new Error('未获取定位权限，请手动搜索并切换城市'))
      },
      { timeout: 8000, maximumAge: 300000 },
    )
  })
}
