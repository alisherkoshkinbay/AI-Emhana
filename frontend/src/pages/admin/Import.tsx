import { useState } from 'react'
import { Copy } from 'lucide-react'
import ImportPanel, { type ImportResult } from '../../components/ImportPanel'
import { PageHeader, Tabs, toast } from '../../components/ui'

const T = {
  doctors: `full_name;email;phone;specialty;clinic;room;experience
Жанар Тестова;zhanar.t@emhana.kz;+77011112233;Терапевт;Алмалы отбасылық емханасы;118;6
Арман Тестов;arman.t@emhana.kz;87019998877;cardiology;Әуезов қалалық емханасы;214;12`,
  patients: `full_name;email;phone;birth_date;gender
Әлия Тестқызы;aliya.t@mail.kz;+77075554433;15.03.1998;әйел
Нұрлан Тестұлы;nurlan.t@mail.kz;;02.11.1975;ер`,
}

/** Clinic onboarding: staff and patient lists from the clinic's own system, uploaded once. */
export default function AdminImport() {
  const [kind, setKind] = useState<'doctors' | 'patients'>('doctors')
  const accountsTable = (r: ImportResult) => r.accounts?.length ? (
    <div className="mt-3">
      <p className="text-sm text-slate-600">Уақытша құпиясөздер <b>тек қазір</b> көрсетіледі (базада тек хэш сақталады). Қызметкерлерге беріп, бірінші кіргенде ауыстыруды сұраңыз.</p>
      <button className="btn-secondary btn-sm mt-2" onClick={() => { navigator.clipboard?.writeText(r.accounts!.map((a) => `${a.fullName}\t${a.email}\t${a.tempPassword}`).join('\n')); toast('Көшірілді') }}><Copy className="size-3.5" />Көшіру</button>
      <ul className="mt-2 grid gap-1 text-sm">{r.accounts.map((a) => <li key={a.email} className="flex flex-wrap gap-x-3 rounded-lg bg-slate-50 px-3 py-1.5"><b>{a.fullName}</b><span>{a.email}</span><code className="text-brand-700">{a.tempPassword}</code></li>)}</ul>
    </div>) : null
  return (
    <>
      <PageHeader title="Деректерді жаппай жүктеу" subtitle="Емхананы қосқанда дәрігерлер мен пациенттер тізімі бір рет CSV файлмен жүктеледі — ешкім қолмен қайта енгізбейді" />
      <div className="mb-4"><Tabs<'doctors' | 'patients'> value={kind} onChange={setKind} items={[{ value: 'doctors', label: 'Дәрігерлер' }, { value: 'patients', label: 'Пациенттер' }]} /></div>
      {kind === 'doctors'
        ? <ImportPanel key="d" endpoint="/admin/import" extra={{ kind: 'doctors' }} template={T.doctors} templateName="dariger-ulgi.csv"
            columns={['Аты-жөні', 'Email', 'Мамандық', 'Емхана', 'Кабинет']} onSaved={accountsTable}
            renderRow={(r) => [String(r.fullName), String(r.email), String(r.specialty), String(r.clinicName), String(r.room)]} />
        : <ImportPanel key="p" endpoint="/admin/import" extra={{ kind: 'patients' }} template={T.patients} templateName="pacient-ulgi.csv"
            columns={['Аты-жөні', 'Email', 'Туған күні', 'Жынысы']} onSaved={accountsTable}
            renderRow={(r) => [String(r.fullName), String(r.email), String(r.birthDate ?? '—'), r.gender === 'female' ? 'әйел' : r.gender === 'male' ? 'ер' : '—']} />}
    </>
  )
}
