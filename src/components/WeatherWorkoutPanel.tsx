import { useMemo, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Compass,
  Flame,
  Home,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
  Trees,
  Wind,
} from 'lucide-react'
import { addActivityLog } from '../db/dailyfitDb'
import type { BodyStatusLog } from '../types/dailyfit'
import { getLocalDateString } from '../utils/date'
import {
  fetchWeatherByCoords,
  getBrowserCoordinates,
  loadCachedWeather,
  searchCities,
  type CitySearchResult,
  type WeatherSnapshot,
} from '../utils/weather'
import {
  generateWorkoutRecommendations,
  type WorkoutRecommendation,
} from '../utils/workoutAdvisor'

interface WeatherWorkoutPanelProps {
  latestStatus?: BodyStatusLog
}

export function WeatherWorkoutPanel({
  latestStatus,
}: WeatherWorkoutPanelProps) {
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() =>
    loadCachedWeather(),
  )
  const [cityQuery, setCityQuery] = useState('')
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isLoadingWeather, setIsLoadingWeather] = useState(false)
  const [weatherError, setWeatherError] = useState<string | null>(null)

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [checkedInMsg, setCheckedInMsg] = useState<string | null>(null)

  const recommendations = useMemo(
    () => generateWorkoutRecommendations(weather, latestStatus),
    [weather, latestStatus],
  )

  async function handleLocateMe() {
    setWeatherError(null)
    setIsLoadingWeather(true)
    try {
      const coords = await getBrowserCoordinates()
      const snapshot = await fetchWeatherByCoords(
        coords.latitude,
        coords.longitude,
        '当前定位',
      )
      setWeather(snapshot)
      setCityResults([])
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : '定位失败，请手动搜索城市',
      )
    } finally {
      setIsLoadingWeather(false)
    }
  }

  async function handleSearchCity(e: FormEvent) {
    e.preventDefault()
    if (!cityQuery.trim()) return
    setWeatherError(null)
    setIsSearching(true)
    try {
      const results = await searchCities(cityQuery)
      setCityResults(results)
      if (results.length === 0) {
        setWeatherError('未找到匹配城市，请尝试输入中文或英文城市名（如 北京 / Shanghai）')
      }
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : '城市搜索失败，请稍后重试',
      )
    } finally {
      setIsSearching(false)
    }
  }

  async function handleSelectCity(city: CitySearchResult) {
    setWeatherError(null)
    setIsLoadingWeather(true)
    setCityResults([])
    setCityQuery('')
    try {
      const label = city.admin1 ? `${city.name} · ${city.admin1}` : city.name
      const snapshot = await fetchWeatherByCoords(
        city.latitude,
        city.longitude,
        label,
      )
      setWeather(snapshot)
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : '获取城市天气失败',
      )
    } finally {
      setIsLoadingWeather(false)
    }
  }

  function toggleGuide(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  async function handleCheckInPlan(plan: WorkoutRecommendation) {
    await addActivityLog({
      date: getLocalDateString(),
      typeName: plan.title,
      durationMin: plan.durationMin,
      caloriesBurned: plan.estimatedCalories,
      note: `按推荐方案打卡（${plan.environment === 'outdoor' ? '室外' : '室内'}）`,
    })
    setCheckedInMsg(`已按「${plan.title}」打卡并写入今日运动记录`)
    window.setTimeout(() => setCheckedInMsg(null), 3000)
  }

  return (
    <section className="rounded-2xl bg-[#14181F] border border-white/10 p-6 space-y-5">
      {/* 顶部：实时天气与城市切换 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
            <CloudSun className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              实时天气与今日运动指导
            </h2>
            <p className="text-xs text-gray-400">
              结合实时天气与最新身体状态，智能生成室内/室外锻炼方案
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLocateMe()}
          disabled={isLoadingWeather}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 disabled:opacity-50 text-[#3B82F6] border border-[#3B82F6]/30 px-3 py-2 text-xs font-medium transition cursor-pointer"
        >
          {isLoadingWeather ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Compass className="w-3.5 h-3.5" />
          )}
          定位查天气
        </button>
      </div>

      {/* 城市搜索框 + 当前天气展示 */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-5 rounded-xl bg-[#090B0E] border border-white/10 p-4">
          {weather ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-gray-300 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#34D399]" />
                  {weather.cityName}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                    weather.isOutdoorFriendly
                      ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {weather.isOutdoorFriendly ? '适宜户外' : '建议室内'}
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold text-white tabular-nums">
                  {weather.temperatureC}°C
                </span>
                <span className="text-sm text-gray-300">
                  {weather.conditionLabel}
                </span>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-gray-400 tabular-nums">
                <Wind className="w-3.5 h-3.5 text-[#3B82F6]" />
                风速 {weather.windSpeedKmh} km/h
              </p>
            </div>
          ) : (
            <div className="py-2">
              <p className="text-sm font-medium text-gray-200">尚未获取天气</p>
              <p className="text-xs text-gray-500 mt-1">
                点击“定位查天气”或在右侧搜索城市（免 API Key）
              </p>
            </div>
          )}
        </div>

        <div className="md:col-span-7 space-y-2">
          <form
            onSubmit={(e) => void handleSearchCity(e)}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="手动切换城市（例如：北京、上海、深圳）"
                aria-label="搜索城市"
                className="w-full rounded-xl bg-[#090B0E] border border-white/10 pl-9 pr-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-[#34D399]"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="rounded-xl bg-white/10 hover:bg-white/15 text-white px-4 py-2.5 text-sm font-medium transition cursor-pointer shrink-0"
            >
              {isSearching ? '搜索中...' : '搜索城市'}
            </button>
          </form>

          {weatherError && (
            <p className="text-xs text-amber-300">{weatherError}</p>
          )}

          {cityResults.length > 0 && (
            <ul className="rounded-xl bg-[#090B0E] border border-white/15 divide-y divide-white/5 overflow-hidden">
              {cityResults.map((city) => (
                <li key={city.id}>
                  <button
                    type="button"
                    onClick={() => void handleSelectCity(city)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs text-gray-200 hover:bg-white/10 transition cursor-pointer"
                  >
                    <span className="font-medium">
                      {city.name}
                      {city.admin1 ? ` · ${city.admin1}` : ''}
                    </span>
                    <span className="text-gray-500">{city.country ?? ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {checkedInMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-[#34D399]/15 border border-[#34D399]/35 px-4 py-2.5 text-xs font-medium text-[#34D399]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {checkedInMsg}
        </div>
      )}

      {/* 2 个今日推荐运动方案 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {recommendations.map((plan) => {
          const isExpanded = Boolean(expandedIds[plan.id])
          const isOutdoor = plan.environment === 'outdoor'
          return (
            <div
              key={plan.id}
              className="rounded-xl bg-[#090B0E] border border-white/10 p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                      isOutdoor
                        ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                        : 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30'
                    }`}
                  >
                    {isOutdoor ? (
                      <Trees className="w-3 h-3" />
                    ) : (
                      <Home className="w-3 h-3" />
                    )}
                    {isOutdoor ? '室外推荐' : '室内推荐'}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {plan.intensityLabel}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-white">
                  {plan.title}
                </h3>

                <p className="text-xs text-gray-400 leading-relaxed">
                  {plan.reason}
                </p>

                <div className="flex items-center gap-4 text-xs text-gray-300 tabular-nums">
                  <span>预计 {plan.durationMin} 分钟</span>
                  <span className="inline-flex items-center gap-1 text-[#34D399]">
                    <Flame className="w-3.5 h-3.5" />约 {plan.estimatedCalories}{' '}
                    kcal
                  </span>
                </div>

                {/* 可展开的分步运动指导 */}
                {isExpanded && (
                  <div className="mt-3 space-y-2.5 rounded-xl bg-[#14181F] border border-white/10 p-3.5 text-xs">
                    <div>
                      <p className="font-semibold text-[#34D399] mb-1">
                        1. 练前热身
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-gray-300">
                        {plan.guide.warmup.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-[#3B82F6] mb-1">
                        2. 核心动作与节奏
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-gray-300">
                        {plan.guide.core.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-200 mb-1">
                        3. 练后拉伸
                      </p>
                      <ul className="list-disc list-inside space-y-1 text-gray-300">
                        {plan.guide.cooldown.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 p-2 text-[11px] text-amber-200/90">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{plan.guide.safetyTip}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => toggleGuide(plan.id)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 border border-white/10 px-3 py-2 text-xs font-medium transition cursor-pointer"
                >
                  {isExpanded ? (
                    <>
                      收起指导
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      分步指导
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckInPlan(plan)}
                  className="flex-1 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399]/25 text-[#34D399] border border-[#34D399]/35 px-3 py-2 text-xs font-semibold transition cursor-pointer"
                >
                  按此方案打卡
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
