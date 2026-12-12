import { User } from 'lucide-react'

export function ProfilePage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-wider text-gray-400">
          个人档案与设置
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
          我的目标
        </h1>
      </div>

      <section className="rounded-2xl bg-[#14181F] border border-white/10 p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30 mb-4">
          <User className="w-7 h-7" />
        </div>
        <span className="inline-flex items-center rounded-full bg-[#34D399]/15 px-3 py-1 text-xs font-medium text-[#34D399] border border-[#34D399]/30 mb-3">
          即将上线
        </span>
        <h2 className="text-lg font-semibold text-white">
          个人档案与目标配置预留页
        </h2>
        <p className="text-sm text-gray-400 mt-2 max-w-md mx-auto leading-relaxed">
          后续将在这里支持自定义身高、目标体重、每日热量/蛋白质/脂肪/碳水与饮水目标，以及数据导入导出功能。
        </p>
      </section>
    </div>
  )
}
