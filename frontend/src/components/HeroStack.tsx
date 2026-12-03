import { Bot, CheckCircle2 } from 'lucide-react'

/** Landing hero illustration: three app cards floating in 3D space (pure CSS transforms). */
export default function HeroStack() {
  const tile = 'absolute rounded-3xl border border-[#8fb2ff1f] bg-[linear-gradient(180deg,#121a31,#0d1326)] shadow-[inset_0_1px_0_rgb(255_255_255/.06),0_10px_0_#050913,0_30px_50px_-20px_rgb(0_0_0/.85)]'
  return (
    <div className="relative h-[460px] sm:h-[520px] [perspective:1400px]" aria-hidden>
      <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 size-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(58_111_242/.35),transparent_65%)]" />
      <div className="absolute inset-0 [transform-style:preserve-3d] [transform:rotateX(16deg)_rotateY(-22deg)_rotateZ(3deg)] motion-safe:animate-[float_7s_ease-in-out_infinite]">
        <div className={`${tile} left-[4%] top-[6%] w-[78%] max-w-[380px] p-5`}>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#6b9bff26] text-brand-700"><Bot className="size-5" /></span>
            <div><p className="text-xs text-slate-500">AI ұсынысы</p><p className="text-lg font-extrabold">ЛОР-дәрігер</p></div>
            <span className="ml-auto rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">1–2 күн ішінде</span>
          </div>
          <div className="mt-4 grid gap-1.5 text-xs text-slate-600">
            <div className="flex justify-between"><span>ЛОР</span><span>91%</span></div>
            <div className="h-2 rounded-full bg-slate-200"><div className="h-full w-[91%] rounded-full bg-gradient-to-r from-[#3a6ff2] to-[#6b9bff]" /></div>
            <div className="flex justify-between"><span>Терапевт</span><span>7%</span></div>
            <div className="h-2 rounded-full bg-slate-200"><div className="h-full w-[7%] rounded-full bg-slate-400" /></div>
          </div>
        </div>
        <div className={`${tile} left-[28%] top-[38%] w-[68%] max-w-[360px] p-5 [transform:translateZ(90px)]`}>
          <p className="text-xs text-slate-500">Ең ерте бос уақыт</p>
          <p className="mt-1 flex items-baseline gap-2"><span className="text-4xl font-black text-[#36e2d6]">7 күн</span><span className="text-slate-600">ерте</span></p>
          <div className="mt-3 rounded-xl border border-[#36e2d64d] bg-[#36e2d614] px-3 py-2.5 text-sm"><b>Есіл емханасы</b><span className="float-right text-[#8fe9de]">Ертең 10:30</span></div>
        </div>
        <div className={`${tile} left-[26%] top-[74%] flex w-[52%] max-w-[260px] items-center gap-3 p-4 [transform:translateZ(120px)]`}>
          <span className="grid size-10 place-items-center rounded-xl bg-[linear-gradient(145deg,#4ff0e2,#17b4aa)] text-[#05211e] shadow-[inset_0_1px_0_rgb(255_255_255/.5),0_4px_0_#0c7a73]"><CheckCircle2 className="size-5" /></span>
          <div><p className="font-extrabold">Жазылдыңыз</p><p className="text-xs text-slate-500">Хабарлама жіберілді</p></div>
        </div>
      </div>
    </div>
  )
}
