(function () {
'use strict';
// Person and verification values are fictional. The public unit mapping is
// retained from the reference at the user's explicit request.
const CONFIG = {
  schemaVersion: 1,
  password: 'demo123',
  dataKey: 'social-insurance-demo:data:v1',
  sessionKey: 'social-insurance-demo:session:v1',
  defaults: {
    person: {
      name: '示例人员',
      idMasked: '示例-****',
      socialNo: 'DEMO-001',
    },
    months: {
      pension: 0,
      medical: 0,
      maternity: 0,
      maternityMedical: 0,
      injury: 0,
      unemployment: 0,
    },
    notes: '',
    referenceId: 'DEMO-REF-001',
    units: [
      { code: '910004', name: '社保局南山分局个人缴费窗口' },
      { code: '930004', name: '南山失业人员代缴医疗保险库' }
    ],
  },
  // Optional fictional rows are appended to the 24 initial rows. Give each seed
  // its own nonempty id and YYYYMM period; omitted remaining fields stay empty.
  // Multiple seeds may share a period, but must never share an id.
  recordSeeds: [],
};

const MONTH_FIELDS = [
  { key: 'pension', label: '养老保险' },
  { key: 'medical', label: '医疗保险' },
  { key: 'maternity', label: '生育保险' },
  { key: 'maternityMedical', label: '生育医疗' },
  { key: 'injury', label: '工伤保险' },
  { key: 'unemployment', label: '失业保险' },
];

const RECORD_FIELDS = [
  { key: 'period', label: '缴费时段', type: 'period' },
  { key: 'unitCode', label: '单位编号', type: 'text' },
  { key: 'pension', label: '养老保险缴费基数', type: 'money' },
  { key: 'medical', label: '医疗保险缴费基数', type: 'money' },
  { key: 'medicalTier', label: '医疗保险档次', type: 'text' },
  { key: 'maternity', label: '生育保险/生育医疗缴费基数', type: 'money' },
  { key: 'maternityType', label: '生育保险/生育医疗险种', type: 'text' },
  { key: 'injury', label: '工伤保险缴费基数', type: 'money' },
  { key: 'unemployment', label: '失业保险缴费基数', type: 'money' },
];
Object.assign(window.SocialInsuranceDemo = window.SocialInsuranceDemo || {}, { CONFIG, MONTH_FIELDS, RECORD_FIELDS });
})();
