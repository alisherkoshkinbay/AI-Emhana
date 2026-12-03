import ImportPanel from '../../components/ImportPanel'
import { Badge, PageHeader } from '../../components/ui'
import { LAB_STATUS } from '../../lib/format'

const Y = new Date(Date.now() - 864e5).toLocaleDateString('ru-RU')   // yesterday: sample times must be in the past
const TEMPLATE = `patient_email;test_code;value;taken_at;note
patient@emhana.kz;HGB;118;${Y} 08:30;аш қарынға
patient@emhana.kz;GLU;5,4;${Y} 08:30;
p1@emhana.kz;CHOL;6,1;${Y} 09:10;
p2@emhana.kz;CRP;3;${Y} 09:15;`

/** Bulk upload of results exported from the lab information system (LIS). */
export default function LabImport() {
  return (
    <>
      <PageHeader title="Нәтижелерді файлмен жүктеу" subtitle="Зертхана жүйесінен шыққан CSV: алдымен тексеріледі, қате болса ештеңе сақталмайды" />
      <ImportPanel endpoint="/lab/import" template={TEMPLATE} templateName="zertkhana-natizheler-ulgi.csv"
        columns={['Пациент', 'Талдау', 'Мәні', 'Мәртебе']}
        renderRow={(r) => [String(r.patient), String(r.test), `${r.value} ${r.unit}`,
          <Badge key="s" className={LAB_STATUS[r.status as keyof typeof LAB_STATUS].cls}>{LAB_STATUS[r.status as keyof typeof LAB_STATUS].label}</Badge>]} />
      <p className="mt-4 text-xs text-slate-500">Талдау кодтары: HGB, WBC, RBC, PLT, ESR, GLU, CHOL, ALT, CRP, TSH. Күні: 01.12.2026 08:30 немесе 2026-12-01 08:30. Ондық бөлшек үтірмен де, нүктемен де болады.</p>
    </>
  )
}
