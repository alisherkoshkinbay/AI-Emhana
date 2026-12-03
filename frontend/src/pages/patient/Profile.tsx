import { useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { Card, ErrorBox, PageHeader, Spinner, toast, useAsync } from '../../components/ui'
import { errorText, get, put, type PatientProfile, type Region } from '../../lib/api'
import { BLOOD_TYPES } from '../../lib/format'

export default function Profile() {
  const { data, loading } = useAsync(() => get<PatientProfile>('/patient/profile'))
  const { data: regions } = useAsync(() => get<Region[]>('/regions'))
  const [f, setF] = useState<PatientProfile | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (data) setF(data) }, [data])
  if (loading || !f) return <Spinner />
  const set = <K extends keyof PatientProfile>(k: K, v: PatientProfile[K]) => setF({ ...f, [k]: v })

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      await put('/patient/profile', {
        fullName: f!.fullName, phone: f!.phone ? f!.phone.replace(/[\s()-]/g, '') : '', birthDate: f!.birthDate || null, gender: f!.gender || null,
        bloodType: f!.bloodType || null, allergies: f!.allergies, chronicConditions: f!.chronicConditions, address: f!.address, regionCode: f!.regionCode || null,
      })
      toast('Профиль сақталды')
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Жеке профиль" subtitle="Бұл мәліметтерді тек сіз және сізді қабылдайтын дәрігер көреді" />
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-2">
        <Card className="grid content-start gap-4 p-6">
          <h2 className="font-bold">Жеке мәліметтер</h2>
          <div><label className="label" htmlFor="fn">Аты-жөні</label><input id="fn" className="input" required value={f.fullName} onChange={(e) => set('fullName', e.target.value)} /></div>
          <div><label className="label" htmlFor="em">Email</label><input id="em" className="input bg-slate-50" value={f.email} disabled /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="bd">Туған күні</label><input id="bd" type="date" className="input" value={f.birthDate ?? ''} onChange={(e) => set('birthDate', e.target.value || null)} /></div>
            <div><label className="label" htmlFor="gn">Жынысы</label><select id="gn" className="input" value={f.gender ?? ''} onChange={(e) => set('gender', e.target.value || null)}><option value="">—</option><option value="female">Әйел</option><option value="male">Ер</option></select></div>
          </div>
          <div><label className="label" htmlFor="ph">Телефон</label><input id="ph" className="input" placeholder="+77011234567" value={f.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="rg">Өңір</label><select id="rg" className="input" value={f.regionCode ?? ''} onChange={(e) => set('regionCode', e.target.value || null)}><option value="">—</option>{regions?.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select></div>
            <div><label className="label" htmlFor="ad">Мекенжай</label><input id="ad" className="input" value={f.address} onChange={(e) => set('address', e.target.value)} /></div>
          </div>
        </Card>
        <Card className="grid content-start gap-4 p-6">
          <h2 className="font-bold">Медициналық мәліметтер</h2>
          <div><label className="label" htmlFor="bt">Қан тобы</label><select id="bt" className="input" value={f.bloodType ?? ''} onChange={(e) => set('bloodType', e.target.value || null)}><option value="">Белгісіз</option>{BLOOD_TYPES.map((b) => <option key={b}>{b}</option>)}</select></div>
          <div><label className="label" htmlFor="al">Аллергия</label><textarea id="al" className="input min-h-20" value={f.allergies} onChange={(e) => set('allergies', e.target.value)} placeholder="Мысалы: пенициллин, жаңғақ" /></div>
          <div><label className="label" htmlFor="ch">Созылмалы аурулар</label><textarea id="ch" className="input min-h-20" value={f.chronicConditions} onChange={(e) => set('chronicConditions', e.target.value)} /></div>
          <ErrorBox msg={err} />
          <button className="btn-primary justify-self-start" disabled={busy}><Save className="size-4" />{busy ? 'Сақталып жатыр…' : 'Сақтау'}</button>
        </Card>
      </form>
    </>
  )
}
