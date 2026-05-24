import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ClipboardList,
  Clock3,
  Database,
  Download,
  Droplet,
  Dumbbell,
  FileText,
  HeartPulse,
  Home,
  LineChart as LineChartIcon,
  Pill,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Syringe,
  Target,
  Trash2,
  Upload,
  UserRound,
  Utensils,
  X,
} from "lucide-react";
import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Unit = "mmol/L" | "mg/dL";
type ViewKey = "today" | "records" | "trends" | "report" | "settings";
type EntryStatus = "low" | "inRange" | "high";
type MedicationStatus = "taken" | "missed" | "delayed";

interface PatientProfile {
  name: string;
  diabetesType: string;
  diagnosisYear: string;
  unit: Unit;
  targetLow: number;
  fastingHigh: number;
  afterMealHigh: number;
  randomHigh: number;
  a1cGoal: string;
  doctorName: string;
  emergencyContact: string;
}

interface GlucoseEntry {
  id: string;
  at: string;
  value: number;
  unit: Unit;
  scene: string;
  symptoms: string[];
  tags: string[];
  note: string;
}

interface MealEntry {
  id: string;
  at: string;
  mealType: string;
  carbEstimate: string;
  staplePortion: string;
  photo?: string;
  tags: string[];
  note: string;
}

interface MedicationPlan {
  id: string;
  name: string;
  kind: "oral" | "insulin" | "injectable" | "other";
  dose: string;
  schedule: string;
  times: string[];
  relation: string;
  startDate: string;
  active: boolean;
}

interface MedicationLog {
  id: string;
  planId: string;
  at: string;
  status: MedicationStatus;
  dose: string;
  note: string;
}

interface ExerciseEntry {
  id: string;
  at: string;
  type: string;
  duration: number;
  intensity: string;
  glucoseBefore?: number;
  glucoseAfter?: number;
  note: string;
}

interface EventEntry {
  id: string;
  at: string;
  type: string;
  severity: string;
  glucose?: number;
  symptoms: string;
  action: string;
  recheckAt: string;
  recheckResult: string;
  note: string;
}

interface LabEntry {
  id: string;
  at: string;
  type: string;
  value: string;
  unit: string;
  goal: string;
  note: string;
}

interface AppState {
  profile: PatientProfile;
  glucose: GlucoseEntry[];
  meals: MealEntry[];
  medications: MedicationPlan[];
  medicationLogs: MedicationLog[];
  exercises: ExerciseEntry[];
  events: EventEntry[];
  labs: LabEntry[];
  seededDemo: boolean;
}

interface TimelineItem {
  id: string;
  at: string;
  title: string;
  detail: string;
  kind: string;
  icon: ReactNode;
  image?: string;
  status?: EntryStatus;
}

const STORAGE_KEY = "blood-sugar-record-state-v1";

const sceneOptions = [
  "空腹",
  "早餐前",
  "早餐后1小时",
  "早餐后2小时",
  "午餐前",
  "午餐后2小时",
  "晚餐前",
  "晚餐后2小时",
  "睡前",
  "夜间",
  "运动前",
  "运动后",
  "随机",
  "自定义",
];

const mealOptions = ["早餐", "午餐", "晚餐", "加餐", "夜宵", "饮酒", "自定义"];
const eventOptions = ["低血糖", "高血糖", "身体不适", "生病/发热", "漏餐", "漏药", "压力/熬夜", "饮酒", "自定义"];
const exerciseOptions = ["散步", "慢跑", "骑车", "力量训练", "瑜伽/拉伸", "家务", "自定义"];
const labOptions = ["糖化血红蛋白 A1C", "血压", "体重", "血脂", "肾功能", "尿微量白蛋白", "眼底检查", "足部检查", "自定义"];

const navItems: Array<{ key: ViewKey; label: string; icon: ReactNode }> = [
  { key: "today", label: "今日", icon: <Home size={20} /> },
  { key: "records", label: "记录", icon: <Plus size={20} /> },
  { key: "trends", label: "趋势", icon: <LineChartIcon size={20} /> },
  { key: "report", label: "报告", icon: <FileText size={20} /> },
  { key: "settings", label: "设置", icon: <Settings size={20} /> },
];

function id(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function localInputValue(value = new Date()) {
  const d = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function isoFromLocalInput(value: string) {
  return new Date(value).toISOString();
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function toMmol(value: number, unit: Unit) {
  return unit === "mg/dL" ? value / 18 : value;
}

function fromMmol(value: number, unit: Unit) {
  return unit === "mg/dL" ? Math.round(value * 18) : Number(value.toFixed(1));
}

function glucoseInProfileUnit(entry: GlucoseEntry, unit: Unit) {
  return fromMmol(toMmol(entry.value, entry.unit), unit);
}

function formatGlucose(value: number, unit: Unit) {
  return unit === "mg/dL" ? `${Math.round(value)} mg/dL` : `${value.toFixed(1)} mmol/L`;
}

function highThresholdForScene(scene: string, profile: PatientProfile) {
  if (scene.includes("后")) return profile.afterMealHigh;
  if (scene.includes("随机") || scene.includes("夜间")) return profile.randomHigh;
  return profile.fastingHigh;
}

function classifyGlucose(entry: GlucoseEntry, profile: PatientProfile): EntryStatus {
  const value = toMmol(entry.value, entry.unit);
  const low = toMmol(profile.targetLow, profile.unit);
  const high = toMmol(highThresholdForScene(entry.scene, profile), profile.unit);
  if (value < low) return "low";
  if (value > high) return "high";
  return "inRange";
}

function statusLabel(status: EntryStatus) {
  if (status === "low") return "偏低";
  if (status === "high") return "偏高";
  return "范围内";
}

function daysAgo(days: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function createEmptyState(): AppState {
  return {
    profile: {
      name: "未命名用户",
      diabetesType: "2型糖尿病",
      diagnosisYear: "",
      unit: "mmol/L",
      targetLow: 3.9,
      fastingHigh: 7.2,
      afterMealHigh: 10,
      randomHigh: 10,
      a1cGoal: "7.0%",
      doctorName: "",
      emergencyContact: "",
    },
    glucose: [],
    meals: [],
    medications: [],
    medicationLogs: [],
    exercises: [],
    events: [],
    labs: [],
    seededDemo: false,
  };
}

function createDemoState(): AppState {
  const metforminId = "med-metformin";
  const insulinId = "med-insulin";
  return {
    ...createEmptyState(),
    profile: {
      name: "演示患者",
      diabetesType: "2型糖尿病",
      diagnosisYear: "2021",
      unit: "mmol/L",
      targetLow: 3.9,
      fastingHigh: 7.2,
      afterMealHigh: 10,
      randomHigh: 10,
      a1cGoal: "7.0%",
      doctorName: "内分泌科医生",
      emergencyContact: "家属 138****0000",
    },
    glucose: [
      { id: "g-1", at: daysAgo(0, 7, 5), value: 6.8, unit: "mmol/L", scene: "空腹", symptoms: [], tags: [], note: "睡眠一般" },
      { id: "g-2", at: daysAgo(0, 9, 25), value: 10.6, unit: "mmol/L", scene: "早餐后2小时", symptoms: [], tags: ["粥", "主食偏多"], note: "早餐有白粥和馒头" },
      { id: "g-3", at: daysAgo(0, 12, 2), value: 7.4, unit: "mmol/L", scene: "午餐前", symptoms: [], tags: [], note: "" },
      { id: "g-4", at: daysAgo(1, 7, 12), value: 6.2, unit: "mmol/L", scene: "空腹", symptoms: [], tags: [], note: "" },
      { id: "g-5", at: daysAgo(1, 15, 50), value: 3.6, unit: "mmol/L", scene: "运动后", symptoms: ["出汗", "心慌"], tags: ["低血糖"], note: "饭后散步时间较长" },
      { id: "g-6", at: daysAgo(2, 21, 45), value: 8.1, unit: "mmol/L", scene: "睡前", symptoms: [], tags: [], note: "" },
      { id: "g-7", at: daysAgo(3, 7, 0), value: 7.5, unit: "mmol/L", scene: "空腹", symptoms: [], tags: ["熬夜"], note: "前晚加班" },
      { id: "g-8", at: daysAgo(4, 19, 30), value: 9.4, unit: "mmol/L", scene: "晚餐后2小时", symptoms: [], tags: [], note: "" },
    ],
    meals: [
      { id: "meal-1", at: daysAgo(0, 7, 20), mealType: "早餐", carbEstimate: "约 65g", staplePortion: "白粥一碗、馒头半个", tags: ["主食偏多"], note: "餐后血糖偏高，后续可对比早餐结构。" },
      { id: "meal-2", at: daysAgo(1, 12, 10), mealType: "午餐", carbEstimate: "约 45g", staplePortion: "米饭半碗", tags: ["蔬菜较多"], note: "有鱼、青菜、米饭。" },
    ],
    medications: [
      { id: metforminId, name: "二甲双胍", kind: "oral", dose: "0.5g", schedule: "每日 2 次", times: ["08:00", "18:30"], relation: "餐后", startDate: dateKey(new Date()), active: true },
      { id: insulinId, name: "甘精胰岛素", kind: "insulin", dose: "10U", schedule: "每日 1 次", times: ["22:00"], relation: "睡前", startDate: dateKey(new Date()), active: true },
    ],
    medicationLogs: [
      { id: "ml-1", planId: metforminId, at: daysAgo(0, 8, 15), status: "taken", dose: "0.5g", note: "" },
      { id: "ml-2", planId: metforminId, at: daysAgo(1, 18, 55), status: "delayed", dose: "0.5g", note: "晚餐延迟" },
      { id: "ml-3", planId: insulinId, at: daysAgo(1, 22, 5), status: "taken", dose: "10U", note: "左腹部" },
    ],
    exercises: [
      { id: "ex-1", at: daysAgo(1, 14, 40), type: "散步", duration: 50, intensity: "中等", glucoseBefore: 6.1, glucoseAfter: 3.6, note: "运动后出现心慌，已补充糖。" },
      { id: "ex-2", at: daysAgo(3, 19, 10), type: "家务", duration: 30, intensity: "轻度", note: "" },
    ],
    events: [
      { id: "ev-1", at: daysAgo(1, 15, 55), type: "低血糖", severity: "中", glucose: 3.6, symptoms: "出汗、心慌", action: "补充糖水并休息", recheckAt: daysAgo(1, 16, 15), recheckResult: "5.2 mmol/L", note: "建议就诊时给医生看运动与低血糖关联。" },
    ],
    labs: [
      { id: "lab-1", at: daysAgo(15, 10, 0), type: "糖化血红蛋白 A1C", value: "7.3", unit: "%", goal: "7.0% 以下", note: "上次复查" },
      { id: "lab-2", at: daysAgo(3, 8, 0), type: "血压", value: "128/78", unit: "mmHg", goal: "按医嘱", note: "" },
      { id: "lab-3", at: daysAgo(3, 8, 5), type: "体重", value: "72.4", unit: "kg", goal: "", note: "" },
    ],
    seededDemo: true,
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDemoState();
    return { ...createEmptyState(), ...JSON.parse(raw) } as AppState;
  } catch {
    return createDemoState();
  }
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(href);
}

function csvCell(value: string | number | undefined) {
  const text = value === undefined ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function buildCsv(state: AppState) {
  const rows: Array<Array<string | number | undefined>> = [["类型", "时间", "主要内容", "数值", "单位", "详情", "备注"]];
  state.glucose.forEach((entry) =>
    rows.push(["血糖", entry.at, entry.scene, entry.value, entry.unit, [...entry.symptoms, ...entry.tags].join(" / "), entry.note]),
  );
  state.meals.forEach((entry) =>
    rows.push(["饮食", entry.at, entry.mealType, entry.carbEstimate, "", `${entry.staplePortion} ${entry.tags.join(" / ")}`, entry.note]),
  );
  state.medicationLogs.forEach((entry) => {
    const plan = state.medications.find((item) => item.id === entry.planId);
    rows.push(["用药", entry.at, plan?.name || "未知药物", entry.dose, "", entry.status, entry.note]);
  });
  state.exercises.forEach((entry) =>
    rows.push(["运动", entry.at, entry.type, entry.duration, "分钟", `${entry.intensity} 前:${entry.glucoseBefore ?? ""} 后:${entry.glucoseAfter ?? ""}`, entry.note]),
  );
  state.events.forEach((entry) =>
    rows.push(["突发事件", entry.at, entry.type, entry.glucose ?? "", state.profile.unit, `${entry.severity} ${entry.symptoms} ${entry.action} 复测:${entry.recheckResult}`, entry.note]),
  );
  state.labs.forEach((entry) =>
    rows.push(["检查", entry.at, entry.type, entry.value, entry.unit, `目标:${entry.goal}`, entry.note]),
  );
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function useAppState() {
  const [state, setState] = useState<AppState>(loadState);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  return [state, setState] as const;
}

function App() {
  const [state, setState] = useAppState();
  const [activeView, setActiveView] = useState<ViewKey>("today");
  const [quickForm, setQuickForm] = useState<"glucose" | "meal" | "med" | "exercise" | "event">("glucose");

  const sortedGlucose = useMemo(
    () => [...state.glucose].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [state.glucose],
  );

  const summary = useMemo(() => buildSummary(state), [state]);
  const timeline = useMemo(() => buildTimeline(state), [state]);

  function addGlucose(entry: GlucoseEntry) {
    setState((current) => ({ ...current, glucose: [entry, ...current.glucose], seededDemo: false }));
  }

  function addMeal(entry: MealEntry) {
    setState((current) => ({ ...current, meals: [entry, ...current.meals], seededDemo: false }));
  }

  function addMedication(plan: MedicationPlan) {
    setState((current) => ({ ...current, medications: [plan, ...current.medications], seededDemo: false }));
  }

  function addMedicationLog(log: MedicationLog) {
    setState((current) => ({ ...current, medicationLogs: [log, ...current.medicationLogs], seededDemo: false }));
  }

  function addExercise(entry: ExerciseEntry) {
    setState((current) => ({ ...current, exercises: [entry, ...current.exercises], seededDemo: false }));
  }

  function addEvent(entry: EventEntry) {
    setState((current) => ({ ...current, events: [entry, ...current.events], seededDemo: false }));
  }

  function addLab(entry: LabEntry) {
    setState((current) => ({ ...current, labs: [entry, ...current.labs], seededDemo: false }));
  }

  function updateProfile(profile: PatientProfile) {
    setState((current) => ({ ...current, profile, seededDemo: false }));
  }

  function resetDemo() {
    setState(createDemoState());
  }

  function clearData() {
    setState(createEmptyState());
  }

  function removeRecord(kind: keyof Pick<AppState, "glucose" | "meals" | "medicationLogs" | "exercises" | "events" | "labs">, idToRemove: string) {
    setState((current) => ({
      ...current,
      [kind]: current[kind].filter((item) => item.id !== idToRemove),
      seededDemo: false,
    }));
  }

  return (
    <div className="app-shell">
      <aside className="side-nav" aria-label="主导航">
        <div className="brand">
          <span className="brand-mark"><Droplet size={24} /></span>
          <div>
            <strong>血糖记录助手</strong>
            <span>就诊协作原型</span>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => (
            <button
              className={`nav-button ${activeView === item.key ? "is-active" : ""}`}
              key={item.key}
              onClick={() => setActiveView(item.key)}
              title={item.label}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">面向患者日常记录，也方便医生快速读懂</p>
            <h1>{state.profile.name}的血糖记录</h1>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" title="导出 CSV" type="button" onClick={() => downloadFile("blood-sugar-record.csv", buildCsv(state), "text/csv;charset=utf-8")}>
              <Download size={19} />
            </button>
            <button className="icon-button" title="打印报告" type="button" onClick={() => window.print()}>
              <Printer size={19} />
            </button>
          </div>
        </header>

        {state.seededDemo && (
          <section className="notice-band" aria-label="演示数据提示">
            <Sparkles size={18} />
            <span>演示数据，录入后自动切换。</span>
            <button type="button" onClick={clearData}>清空</button>
          </section>
        )}

        {activeView === "today" && (
          <TodayView
            state={state}
            summary={summary}
            timeline={timeline}
            quickForm={quickForm}
            setQuickForm={setQuickForm}
            onAddGlucose={addGlucose}
            onAddMeal={addMeal}
            onAddMedicationLog={addMedicationLog}
            onAddExercise={addExercise}
            onAddEvent={addEvent}
          />
        )}

        {activeView === "records" && (
          <RecordsView
            state={state}
            onAddGlucose={addGlucose}
            onAddMeal={addMeal}
            onAddMedication={addMedication}
            onAddMedicationLog={addMedicationLog}
            onAddExercise={addExercise}
            onAddEvent={addEvent}
            onAddLab={addLab}
            onRemove={removeRecord}
          />
        )}

        {activeView === "trends" && <TrendsView state={state} summary={summary} sortedGlucose={sortedGlucose} />}

        {activeView === "report" && (
          <ReportView
            state={state}
            summary={summary}
            onExportCsv={() => downloadFile("blood-sugar-record.csv", buildCsv(state), "text/csv;charset=utf-8")}
            onExportJson={() => downloadFile("blood-sugar-record.json", JSON.stringify(state, null, 2), "application/json;charset=utf-8")}
          />
        )}

        {activeView === "settings" && (
          <SettingsView
            profile={state.profile}
            onUpdateProfile={updateProfile}
            onResetDemo={resetDemo}
            onClearData={clearData}
          />
        )}
      </main>

      <nav className="mobile-nav" aria-label="移动端主导航">
        {navItems.map((item) => (
          <button
            className={activeView === item.key ? "is-active" : ""}
            key={item.key}
            onClick={() => setActiveView(item.key)}
            title={item.label}
            type="button"
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function buildSummary(state: AppState) {
  const profile = state.profile;
  const now = Date.now();
  const today = dateKey(new Date());
  const last7 = state.glucose.filter((entry) => now - new Date(entry.at).getTime() <= 7 * 24 * 60 * 60 * 1000);
  const todayGlucose = state.glucose.filter((entry) => dateKey(entry.at) === today);
  const abnormal = last7.filter((entry) => classifyGlucose(entry, profile) !== "inRange");
  const lowCount = last7.filter((entry) => classifyGlucose(entry, profile) === "low").length;
  const highCount = last7.filter((entry) => classifyGlucose(entry, profile) === "high").length;
  const latest = [...state.glucose].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0];
  const avgMmol =
    last7.length === 0 ? undefined : last7.reduce((total, entry) => total + toMmol(entry.value, entry.unit), 0) / last7.length;
  const inRangePct = last7.length === 0 ? 0 : Math.round(((last7.length - abnormal.length) / last7.length) * 100);
  const medicationTakenToday = state.medicationLogs.filter((log) => dateKey(log.at) === today && log.status === "taken").length;
  const activeMedicationSlots = state.medications.filter((plan) => plan.active).reduce((total, plan) => total + Math.max(plan.times.length, 1), 0);
  const nextMedication = getNextMedication(state.medications);

  return {
    latest,
    todayCount: todayGlucose.length,
    avg7d: avgMmol === undefined ? undefined : fromMmol(avgMmol, profile.unit),
    abnormalCount: abnormal.length,
    lowCount,
    highCount,
    inRangePct,
    medicationTakenToday,
    activeMedicationSlots,
    nextMedication,
  };
}

function getNextMedication(plans: MedicationPlan[]) {
  const active = plans.filter((plan) => plan.active);
  if (active.length === 0) return undefined;
  const now = new Date();
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const slots = active.flatMap((plan) =>
    (plan.times.length ? plan.times : ["--:--"]).map((time) => {
      const [h = "0", m = "0"] = time.split(":");
      return { plan, time, minutes: Number(h) * 60 + Number(m) };
    }),
  );
  return slots.sort((a, b) => {
    const aDelta = a.minutes >= minutesNow ? a.minutes - minutesNow : a.minutes + 1440 - minutesNow;
    const bDelta = b.minutes >= minutesNow ? b.minutes - minutesNow : b.minutes + 1440 - minutesNow;
    return aDelta - bDelta;
  })[0];
}

function buildTimeline(state: AppState): TimelineItem[] {
  const glucose = state.glucose.map((entry) => {
    const status = classifyGlucose(entry, state.profile);
    return {
      id: entry.id,
      at: entry.at,
      title: `${entry.scene} ${formatGlucose(glucoseInProfileUnit(entry, state.profile.unit), state.profile.unit)}`,
      detail: [statusLabel(status), entry.note, entry.tags.join(" / ")].filter(Boolean).join(" · "),
      kind: "血糖",
      icon: <Droplet size={18} />,
      status,
    };
  });
  const meals = state.meals.map((entry) => ({
    id: entry.id,
    at: entry.at,
    title: `${entry.mealType}记录`,
    detail: [entry.staplePortion, entry.carbEstimate, entry.note].filter(Boolean).join(" · "),
    kind: "饮食",
    icon: <Utensils size={18} />,
    image: entry.photo,
  }));
  const meds = state.medicationLogs.map((entry) => ({
    id: entry.id,
    at: entry.at,
    title: `用药${entry.status === "taken" ? "已服" : entry.status === "missed" ? "漏服" : "延迟"}`,
    detail: [entry.dose, entry.note].filter(Boolean).join(" · "),
    kind: "用药",
    icon: <Pill size={18} />,
  }));
  const exercises = state.exercises.map((entry) => ({
    id: entry.id,
    at: entry.at,
    title: `${entry.type} ${entry.duration} 分钟`,
    detail: [entry.intensity, entry.note].filter(Boolean).join(" · "),
    kind: "运动",
    icon: <Dumbbell size={18} />,
  }));
  const events = state.events.map((entry) => ({
    id: entry.id,
    at: entry.at,
    title: `${entry.type}事件`,
    detail: [entry.symptoms, entry.action, entry.recheckResult ? `复测 ${entry.recheckResult}` : ""].filter(Boolean).join(" · "),
    kind: "突发",
    icon: <AlertTriangle size={18} />,
  }));
  return [...glucose, ...meals, ...meds, ...exercises, ...events].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

function TodayView({
  state,
  summary,
  timeline,
  quickForm,
  setQuickForm,
  onAddGlucose,
  onAddMeal,
  onAddMedicationLog,
  onAddExercise,
  onAddEvent,
}: {
  state: AppState;
  summary: ReturnType<typeof buildSummary>;
  timeline: TimelineItem[];
  quickForm: "glucose" | "meal" | "med" | "exercise" | "event";
  setQuickForm: (value: "glucose" | "meal" | "med" | "exercise" | "event") => void;
  onAddGlucose: (entry: GlucoseEntry) => void;
  onAddMeal: (entry: MealEntry) => void;
  onAddMedicationLog: (entry: MedicationLog) => void;
  onAddExercise: (entry: ExerciseEntry) => void;
  onAddEvent: (entry: EventEntry) => void;
}) {
  const latest = summary.latest;
  const [filter, setFilter] = useState<GlucoseFilter>("today");
  const [entryOpen, setEntryOpen] = useState(false);
  const filteredEntries = useMemo(
    () => filterGlucoseEntries(state.glucose, filter, state.profile),
    [filter, state.glucose, state.profile],
  );
  const latestStatus = latest ? classifyGlucose(latest, state.profile) : undefined;
  const quickItems: Array<{ key: typeof quickForm; label: string; icon: ReactNode }> = [
    { key: "glucose", label: "血糖", icon: <Droplet size={18} /> },
    { key: "meal", label: "饮食", icon: <Camera size={18} /> },
    { key: "med", label: "用药", icon: <Pill size={18} /> },
    { key: "exercise", label: "运动", icon: <Dumbbell size={18} /> },
    { key: "event", label: "突发", icon: <ShieldAlert size={18} /> },
  ];

  return (
    <div className="patient-home">
      <section className={`patient-hero ${latestStatus || ""}`}>
        <div className="hero-kicker">
          <span><HeartPulse size={18} /></span>
          <strong>今天血糖</strong>
          <em>{latest ? statusLabel(latestStatus!) : "待记录"}</em>
        </div>
        <div className="hero-reading">
          <strong>{latest ? formatGlucose(glucoseInProfileUnit(latest, state.profile.unit), state.profile.unit) : "还没有记录"}</strong>
          <span>{latest ? `${latest.scene} · ${formatDateTime(latest.at)}` : "先记一次，后面才看得出规律"}</span>
          {latest && <small>{patientStatusHint(latestStatus!, latest.scene)}</small>}
        </div>
        <div className="hero-actions">
          <button className="primary-button" type="button" onClick={() => { setQuickForm("glucose"); setEntryOpen(true); }}>
            <Droplet size={18} />
            记血糖
          </button>
          <button className="secondary-button" type="button" onClick={() => { setQuickForm("meal"); setEntryOpen(true); }}>
            <Camera size={18} />
            拍饮食
          </button>
        </div>
      </section>

      <section className="patient-stats" aria-label="今日摘要">
        <SummaryPill icon={<Activity size={18} />} label="今日测量" value={`${summary.todayCount} 次`} />
        <SummaryPill icon={<Target size={18} />} label="7日达标" value={`${summary.inRangePct}%`} />
        <SummaryPill icon={<AlertTriangle size={18} />} label="异常" value={`${summary.abnormalCount} 次`} tone={summary.abnormalCount ? "alert" : undefined} />
        <SummaryPill icon={<Bell size={18} />} label="下次用药" value={summary.nextMedication ? summary.nextMedication.time : "未设"} />
      </section>

      <section className="surface quick-entry-panel app-card">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">快速记录</p>
            <h2>{entryOpen ? "先记最重要的，其他以后补" : "常用记录"}</h2>
          </div>
          {entryOpen && (
            <button className="ghost-icon" title="收起" type="button" onClick={() => setEntryOpen(false)}>
              <X size={16} />
            </button>
          )}
        </div>
        <div className="quick-actions" role="tablist" aria-label="快速记录类型">
          {quickItems.map((item) => (
            <button
              className={quickForm === item.key ? "is-active" : ""}
              key={item.key}
              onClick={() => { setQuickForm(item.key); setEntryOpen(true); }}
              type="button"
              title={`记录${item.label}`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        {entryOpen && (
          <>
            {quickForm === "glucose" && <QuickGlucoseForm profile={state.profile} onAdd={onAddGlucose} />}
            {quickForm === "meal" && <MealForm onAdd={onAddMeal} compact />}
            {quickForm === "med" && <MedicationLogForm plans={state.medications} onAdd={onAddMedicationLog} compact />}
            {quickForm === "exercise" && <ExerciseForm profile={state.profile} onAdd={onAddExercise} compact />}
            {quickForm === "event" && <EventForm profile={state.profile} onAdd={onAddEvent} compact />}
          </>
        )}
      </section>

      <section className="surface data-board app-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">血糖数据</p>
              <h2>最近记录</h2>
            </div>
            <span className="subtle-count">{filteredEntries.length} 条</span>
          </div>

          <div className="filter-bar" role="tablist" aria-label="血糖记录筛选">
            {glucoseFilterOptions.map((item) => (
              <button
                className={filter === item.key ? "is-active" : ""}
                key={item.key}
                onClick={() => setFilter(item.key)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>

          <MiniGlucoseChart entries={filteredEntries} profile={state.profile} />
          <PatientGlucoseList entries={filteredEntries} profile={state.profile} />
          <ContextSnapshot state={state} timeline={timeline.slice(0, 5)} />
      </section>
    </div>
  );
}

type GlucoseFilter = "today" | "all" | "abnormal" | "fasting" | "afterMeal";

const glucoseFilterOptions: Array<{ key: GlucoseFilter; label: string }> = [
  { key: "today", label: "今天" },
  { key: "abnormal", label: "异常" },
  { key: "fasting", label: "空腹" },
  { key: "afterMeal", label: "餐后" },
  { key: "all", label: "全部" },
];

function patientStatusHint(status: EntryStatus, scene: string) {
  if (status === "low") return "偏低记录会在报告里突出显示，方便复盘运动、漏餐或用药时间。";
  if (status === "high" && scene.includes("后")) return "餐后偏高时，建议补一张饮食照片或主食量，复诊更容易说清楚。";
  if (status === "high") return "偏高时可以补记睡眠、压力、用药或饮食原因，方便之后找规律。";
  return "当前在范围内，继续保持记录节奏。";
}

function filterGlucoseEntries(entries: GlucoseEntry[], filter: GlucoseFilter, profile: PatientProfile) {
  const today = dateKey(new Date());
  return [...entries]
    .filter((entry) => {
      if (filter === "today") return dateKey(entry.at) === today;
      if (filter === "abnormal") return classifyGlucose(entry, profile) !== "inRange";
      if (filter === "fasting") return entry.scene.includes("空腹") || entry.scene.includes("前");
      if (filter === "afterMeal") return entry.scene.includes("后");
      return true;
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

function SummaryPill({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone?: "alert";
}) {
  return (
    <article className={`summary-pill ${tone || ""}`}>
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function MiniGlucoseChart({ entries, profile }: { entries: GlucoseEntry[]; profile: PatientProfile }) {
  const chartData = [...entries]
    .reverse()
    .slice(-16)
    .map((entry) => ({
      time: `${pad(new Date(entry.at).getHours())}:${pad(new Date(entry.at).getMinutes())}`,
      value: glucoseInProfileUnit(entry, profile.unit),
    }));
  const lowLine = fromMmol(toMmol(profile.targetLow, profile.unit), profile.unit);
  const highLine = fromMmol(toMmol(profile.randomHigh, profile.unit), profile.unit);

  return (
    <div className="mini-chart-box">
      {chartData.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="glucoseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0f766e" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} minTickGap={18} />
            <YAxis tick={{ fontSize: 11 }} width={32} />
            <Tooltip contentStyle={{ borderRadius: 8, borderColor: "#d7e1df" }} />
            <ReferenceLine y={lowLine} stroke="#d97706" strokeDasharray="4 4" />
            <ReferenceLine y={highLine} stroke="#dc2626" strokeDasharray="4 4" />
            <Area type="monotone" dataKey="value" stroke="#0f766e" strokeWidth={2.5} fill="url(#glucoseFill)" name={profile.unit} />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <EmptyState text="今天还没有血糖记录。" />
      )}
    </div>
  );
}

function GlucoseLedger({ entries, profile }: { entries: GlucoseEntry[]; profile: PatientProfile }) {
  if (!entries.length) {
    return <EmptyState text="当前筛选下没有记录。" />;
  }

  return (
    <div className="ledger-wrap" aria-label="血糖日志">
      <table className="ledger-table">
        <thead>
          <tr>
            <th>时间</th>
            <th>场景</th>
            <th>血糖</th>
            <th>状态</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          {entries.slice(0, 12).map((entry) => {
            const status = classifyGlucose(entry, profile);
            return (
              <tr key={entry.id}>
                <td>{formatDateTime(entry.at)}</td>
                <td>{entry.scene}</td>
                <td><strong>{formatGlucose(glucoseInProfileUnit(entry, profile.unit), profile.unit)}</strong></td>
                <td><span className={`table-status ${status}`}>{statusLabel(status)}</span></td>
                <td>{[entry.note, entry.tags.join(" / ")].filter(Boolean).join(" · ") || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PatientGlucoseList({ entries, profile }: { entries: GlucoseEntry[]; profile: PatientProfile }) {
  if (!entries.length) {
    return <EmptyState text="当前筛选下没有记录。" />;
  }

  return (
    <div className="patient-glucose-list" aria-label="血糖记录列表">
      {entries.slice(0, 8).map((entry) => {
        const status = classifyGlucose(entry, profile);
        return (
          <article className={`patient-glucose-row ${status}`} key={entry.id}>
            <div className="row-time">
              <strong>{formatDateTime(entry.at).slice(6)}</strong>
              <span>{entry.scene}</span>
            </div>
            <div className="row-value">
              <strong>{formatGlucose(glucoseInProfileUnit(entry, profile.unit), profile.unit)}</strong>
              <span>{[entry.note, entry.tags.join(" / ")].filter(Boolean).join(" · ") || "无备注"}</span>
            </div>
            <span className={`table-status ${status}`}>{statusLabel(status)}</span>
          </article>
        );
      })}
    </div>
  );
}

function ContextSnapshot({ state, timeline }: { state: AppState; timeline: TimelineItem[] }) {
  const today = dateKey(new Date());
  const meals = state.meals.filter((entry) => dateKey(entry.at) === today).length;
  const meds = state.medicationLogs.filter((entry) => dateKey(entry.at) === today).length;
  const exercises = state.exercises.filter((entry) => dateKey(entry.at) === today).length;
  const events = state.events.filter((entry) => dateKey(entry.at) === today).length;

  return (
    <div className="context-panel">
      <div className="context-stats" aria-label="今日上下文">
        <span><Utensils size={15} />饮食 {meals}</span>
        <span><Pill size={15} />用药 {meds}</span>
        <span><Dumbbell size={15} />运动 {exercises}</span>
        <span><AlertTriangle size={15} />突发 {events}</span>
      </div>
      <div className="compact-timeline">
        {timeline.map((item) => (
          <div key={`${item.kind}-${item.id}`}>
            <time>{formatDateTime(item.at)}</time>
            <span>{item.title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function QuickGlucoseForm({ profile, onAdd }: { profile: PatientProfile; onAdd: (entry: GlucoseEntry) => void }) {
  const [value, setValue] = useState("");
  const [scene, setScene] = useState(suggestScene());
  const [showMore, setShowMore] = useState(false);
  const [at, setAt] = useState(localInputValue());
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const previewEntry: GlucoseEntry | undefined = value
    ? { id: "preview", at: isoFromLocalInput(at), value: Number(value), unit: profile.unit, scene, symptoms: [], tags: [], note: "" }
    : undefined;
  const previewStatus = previewEntry ? classifyGlucose(previewEntry, profile) : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numeric = Number(value);
    if (!numeric || numeric <= 0) return;
    onAdd({
      id: id("g"),
      at: isoFromLocalInput(at),
      value: numeric,
      unit: profile.unit,
      scene,
      symptoms: [],
      tags: splitList(tags),
      note,
    });
    setValue("");
    setNote("");
    setTags("");
    setAt(localInputValue());
  }

  return (
    <form className="quick-glucose-form" onSubmit={submit}>
      <label className="field large-value">
        <span>血糖值</span>
        <input inputMode="decimal" min="0" onChange={(event) => setValue(event.target.value)} placeholder={profile.unit === "mmol/L" ? "6.8" : "122"} step="0.1" type="number" value={value} />
      </label>
      <label className="field">
        <span>场景</span>
        <select value={scene} onChange={(event) => setScene(event.target.value)}>
          {sceneOptions.filter((option) => option !== "自定义").map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <button className="text-button" type="button" onClick={() => setShowMore(!showMore)}>
        {showMore ? "收起备注" : "补充时间/备注"}
      </button>
      {showMore && (
        <div className="quick-more">
          <label className="field">
            <span>时间</span>
            <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
          </label>
          <TextField label="标签" placeholder="熬夜、饮酒、主食偏多" value={tags} onChange={setTags} />
          <label className="field">
            <span>备注</span>
            <textarea onChange={(event) => setNote(event.target.value)} placeholder="可留空" value={note} />
          </label>
        </div>
      )}
      <div className="form-footer">
        <span className={`status-pill ${previewStatus || ""}`}>{previewStatus ? statusLabel(previewStatus) : profile.unit}</span>
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存
        </button>
      </div>
    </form>
  );
}

function RecordsView({
  state,
  onAddGlucose,
  onAddMeal,
  onAddMedication,
  onAddMedicationLog,
  onAddExercise,
  onAddEvent,
  onAddLab,
  onRemove,
}: {
  state: AppState;
  onAddGlucose: (entry: GlucoseEntry) => void;
  onAddMeal: (entry: MealEntry) => void;
  onAddMedication: (entry: MedicationPlan) => void;
  onAddMedicationLog: (entry: MedicationLog) => void;
  onAddExercise: (entry: ExerciseEntry) => void;
  onAddEvent: (entry: EventEntry) => void;
  onAddLab: (entry: LabEntry) => void;
  onRemove: (
    kind: keyof Pick<AppState, "glucose" | "meals" | "medicationLogs" | "exercises" | "events" | "labs">,
    idToRemove: string,
  ) => void;
}) {
  const [tab, setTab] = useState("glucose");
  const tabs = [
    { key: "glucose", label: "血糖", icon: <Droplet size={18} /> },
    { key: "meal", label: "饮食", icon: <Utensils size={18} /> },
    { key: "medication", label: "药物", icon: <Pill size={18} /> },
    { key: "exercise", label: "运动", icon: <Dumbbell size={18} /> },
    { key: "event", label: "突发", icon: <AlertTriangle size={18} /> },
    { key: "lab", label: "检查", icon: <ClipboardList size={18} /> },
  ];

  return (
    <div className="view-stack">
      <section className="surface">
        <div className="section-heading">
          <div>
            <p className="eyebrow">全量记录</p>
            <h2>把医生需要追溯的上下文补齐</h2>
          </div>
        </div>
        <div className="tabs" role="tablist" aria-label="记录类型">
          {tabs.map((item) => (
            <button
              className={tab === item.key ? "is-active" : ""}
              key={item.key}
              onClick={() => setTab(item.key)}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {tab === "glucose" && <GlucoseForm profile={state.profile} onAdd={onAddGlucose} />}
        {tab === "meal" && <MealForm onAdd={onAddMeal} />}
        {tab === "medication" && (
          <MedicationSection
            plans={state.medications}
            logs={state.medicationLogs}
            onAddPlan={onAddMedication}
            onAddLog={onAddMedicationLog}
          />
        )}
        {tab === "exercise" && <ExerciseForm profile={state.profile} onAdd={onAddExercise} />}
        {tab === "event" && <EventForm profile={state.profile} onAdd={onAddEvent} />}
        {tab === "lab" && <LabForm onAdd={onAddLab} />}
      </section>

      <section className="record-lists">
        <RecordList
          title="血糖记录"
          items={state.glucose}
          render={(entry) => `${formatDateTime(entry.at)} · ${entry.scene} · ${formatGlucose(glucoseInProfileUnit(entry, state.profile.unit), state.profile.unit)}${entry.note ? ` · ${entry.note}` : ""}`}
          onRemove={(entry) => onRemove("glucose", entry.id)}
        />
        <RecordList
          title="饮食记录"
          items={state.meals}
          render={(entry) => `${formatDateTime(entry.at)} · ${entry.mealType} · ${entry.staplePortion || "未填主食"}${entry.carbEstimate ? ` · ${entry.carbEstimate}` : ""}`}
          onRemove={(entry) => onRemove("meals", entry.id)}
        />
        <RecordList
          title="运动记录"
          items={state.exercises}
          render={(entry) => `${formatDateTime(entry.at)} · ${entry.type} · ${entry.duration} 分钟 · ${entry.intensity}`}
          onRemove={(entry) => onRemove("exercises", entry.id)}
        />
      </section>
    </div>
  );
}

function TrendsView({
  state,
  summary,
  sortedGlucose,
}: {
  state: AppState;
  summary: ReturnType<typeof buildSummary>;
  sortedGlucose: GlucoseEntry[];
}) {
  const chartData = [...sortedGlucose]
    .reverse()
    .slice(-30)
    .map((entry) => ({
      time: `${new Date(entry.at).getMonth() + 1}/${new Date(entry.at).getDate()} ${pad(new Date(entry.at).getHours())}:${pad(new Date(entry.at).getMinutes())}`,
      value: glucoseInProfileUnit(entry, state.profile.unit),
      scene: entry.scene,
      status: statusLabel(classifyGlucose(entry, state.profile)),
    }));

  const dailyData = useMemo(() => {
    const groups = new Map<string, { values: number[]; lows: number; highs: number }>();
    sortedGlucose.forEach((entry) => {
      const key = dateKey(entry.at);
      const group = groups.get(key) || { values: [], lows: 0, highs: 0 };
      group.values.push(glucoseInProfileUnit(entry, state.profile.unit));
      const status = classifyGlucose(entry, state.profile);
      if (status === "low") group.lows += 1;
      if (status === "high") group.highs += 1;
      groups.set(key, group);
    });
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([day, group]) => ({
        day: day.slice(5),
        avg: Number((group.values.reduce((a, b) => a + b, 0) / group.values.length).toFixed(1)),
        异常: group.lows + group.highs,
      }));
  }, [sortedGlucose, state.profile]);

  const highLine = fromMmol(toMmol(state.profile.randomHigh, state.profile.unit), state.profile.unit);
  const lowLine = fromMmol(toMmol(state.profile.targetLow, state.profile.unit), state.profile.unit);

  return (
    <div className="view-stack">
      <section className="metric-grid">
        <MetricCard icon={<Target size={22} />} label="范围内比例" value={`${summary.inRangePct}%`} meta="基于最近 7 天手动记录" />
        <MetricCard icon={<AlertTriangle size={22} />} label="7日异常" value={`${summary.abnormalCount} 次`} meta={`偏低 ${summary.lowCount} · 偏高 ${summary.highCount}`} tone={summary.abnormalCount ? "high" : "inRange"} />
        <MetricCard icon={<Activity size={22} />} label="7日均值" value={summary.avg7d === undefined ? "暂无" : formatGlucose(summary.avg7d, state.profile.unit)} meta="仅用于趋势观察" />
        <MetricCard icon={<Clock3 size={22} />} label="记录密度" value={`${state.glucose.length} 条`} meta="血糖总记录数" />
      </section>

      <section className="chart-grid">
        <div className="surface chart-surface">
          <div className="section-heading">
            <div>
              <p className="eyebrow">血糖走势</p>
              <h2>最近 30 次测量</h2>
            </div>
          </div>
          <div className="chart-box">
            {chartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" minTickGap={26} tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={42} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#d7e1df" }} />
                  <ReferenceLine y={lowLine} stroke="#d97706" strokeDasharray="4 4" />
                  <ReferenceLine y={highLine} stroke="#dc2626" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="value" stroke="#0f766e" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} name={state.profile.unit} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="记录血糖后会生成趋势图。" />
            )}
          </div>
        </div>

        <div className="surface chart-surface">
          <div className="section-heading">
            <div>
              <p className="eyebrow">日均与异常</p>
              <h2>最近 14 天概览</h2>
            </div>
          </div>
          <div className="chart-box">
            {dailyData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={42} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#d7e1df" }} />
                  <Bar dataKey="avg" fill="#0f766e" radius={[7, 7, 0, 0]} name={`日均 ${state.profile.unit}`} />
                  <Bar dataKey="异常" fill="#e86f51" radius={[7, 7, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="暂无足够数据。" />
            )}
          </div>
        </div>
      </section>

      <section className="surface insight-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">模式提示</p>
            <h2>给患者和医生一起看的线索</h2>
          </div>
        </div>
        <PatternInsights state={state} />
      </section>
    </div>
  );
}

function PatternInsights({ state }: { state: AppState }) {
  const last30 = state.glucose.filter((entry) => Date.now() - new Date(entry.at).getTime() <= 30 * 24 * 60 * 60 * 1000);
  const afterMealHighs = last30.filter((entry) => entry.scene.includes("后") && classifyGlucose(entry, state.profile) === "high");
  const lowsAfterExercise = last30.filter((entry) => entry.scene.includes("运动") && classifyGlucose(entry, state.profile) === "low");
  const morningHighs = last30.filter((entry) => entry.scene.includes("空腹") && classifyGlucose(entry, state.profile) === "high");
  const insights = [
    afterMealHighs.length ? `餐后偏高 ${afterMealHighs.length} 次，建议在报告中结合饮食照片和主食量给医生查看。` : "餐后记录暂未显示明显偏高模式。",
    lowsAfterExercise.length ? `运动相关低血糖 ${lowsAfterExercise.length} 次，运动前后血糖和补糖处理值得重点复盘。` : "运动前后记录暂未显示低血糖聚集。",
    morningHighs.length ? `空腹偏高 ${morningHighs.length} 次，可与睡眠、夜宵、晚间用药记录一起观察。` : "空腹血糖暂无连续偏高线索。",
  ];

  return (
    <div className="insight-list">
      {insights.map((item) => (
        <div className="insight-item" key={item}>
          <Stethoscope size={18} />
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}

function ReportView({
  state,
  summary,
  onExportCsv,
  onExportJson,
}: {
  state: AppState;
  summary: ReturnType<typeof buildSummary>;
  onExportCsv: () => void;
  onExportJson: () => void;
}) {
  const latestA1c = state.labs
    .filter((lab) => lab.type.includes("A1C") || lab.type.includes("糖化"))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0];
  const activeMeds = state.medications.filter((plan) => plan.active);
  const recentEvents = state.events
    .filter((event) => Date.now() - new Date(event.at).getTime() <= 30 * 24 * 60 * 60 * 1000)
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <div className="view-stack report-view">
      <section className="surface report-header">
        <div>
          <p className="eyebrow">门诊摘要</p>
          <h2>{state.profile.name} · {state.profile.diabetesType}</h2>
          <p className="muted">本报告用于复诊沟通和自我记录，不替代医生诊断或处方调整。</p>
        </div>
        <div className="button-row">
          <button className="primary-button" type="button" onClick={onExportCsv}>
            <Download size={18} />
            CSV
          </button>
          <button className="secondary-button" type="button" onClick={onExportJson}>
            <Database size={18} />
            JSON
          </button>
          <button className="secondary-button" type="button" onClick={() => window.print()}>
            <Printer size={18} />
            打印
          </button>
        </div>
      </section>

      <section className="report-grid">
        <ReportBlock title="基本信息">
          <InfoLine label="诊断类型" value={state.profile.diabetesType} />
          <InfoLine label="确诊年份" value={state.profile.diagnosisYear || "未填写"} />
          <InfoLine label="目标范围" value={`${state.profile.targetLow}-${state.profile.randomHigh} ${state.profile.unit}`} />
          <InfoLine label="主治医生" value={state.profile.doctorName || "未填写"} />
        </ReportBlock>

        <ReportBlock title="血糖概况">
          <InfoLine label="最近血糖" value={summary.latest ? `${formatGlucose(glucoseInProfileUnit(summary.latest, state.profile.unit), state.profile.unit)} · ${summary.latest.scene}` : "暂无"} />
          <InfoLine label="7日均值" value={summary.avg7d === undefined ? "暂无" : formatGlucose(summary.avg7d, state.profile.unit)} />
          <InfoLine label="范围内比例" value={`${summary.inRangePct}%`} />
          <InfoLine label="异常次数" value={`偏低 ${summary.lowCount} 次，偏高 ${summary.highCount} 次`} />
        </ReportBlock>

        <ReportBlock title="当前用药">
          {activeMeds.length ? (
            activeMeds.map((med) => (
              <InfoLine key={med.id} label={med.name} value={`${med.dose} · ${med.schedule} · ${med.relation}`} />
            ))
          ) : (
            <p className="muted">暂无药物设定。</p>
          )}
        </ReportBlock>

        <ReportBlock title="检查与随访">
          <InfoLine label="最近 A1C" value={latestA1c ? `${latestA1c.value}${latestA1c.unit} · ${formatDate(latestA1c.at)}` : "未记录"} />
          <InfoLine label="检查记录" value={`${state.labs.length} 条`} />
          <InfoLine label="30日突发事件" value={`${recentEvents.length} 条`} />
          <InfoLine label="紧急联系人" value={state.profile.emergencyContact || "未填写"} />
        </ReportBlock>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <p className="eyebrow">医生重点</p>
            <h2>建议复诊时优先讨论</h2>
          </div>
        </div>
        <PatternInsights state={state} />
        {recentEvents.length > 0 && (
          <div className="event-summary">
            {recentEvents.slice(0, 4).map((event) => (
              <div className="event-row" key={event.id}>
                <AlertTriangle size={18} />
                <span>{formatDateTime(event.at)} · {event.type} · {event.symptoms || "未填症状"} · {event.action || "未填处理"}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SettingsView({
  profile,
  onUpdateProfile,
  onResetDemo,
  onClearData,
}: {
  profile: PatientProfile;
  onUpdateProfile: (profile: PatientProfile) => void;
  onResetDemo: () => void;
  onClearData: () => void;
}) {
  const [draft, setDraft] = useState(profile);

  useEffect(() => setDraft(profile), [profile]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onUpdateProfile({
      ...draft,
      targetLow: Number(draft.targetLow),
      fastingHigh: Number(draft.fastingHigh),
      afterMealHigh: Number(draft.afterMealHigh),
      randomHigh: Number(draft.randomHigh),
    });
  }

  return (
    <div className="view-stack">
      <section className="surface">
        <div className="section-heading">
          <div>
            <p className="eyebrow">个人化设置</p>
            <h2>把目标范围和就诊资料按医嘱设好</h2>
          </div>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <TextField label="姓名/昵称" value={draft.name} onChange={(value) => setDraft({ ...draft, name: value })} />
          <TextField label="糖尿病类型" value={draft.diabetesType} onChange={(value) => setDraft({ ...draft, diabetesType: value })} />
          <TextField label="确诊年份" value={draft.diagnosisYear} onChange={(value) => setDraft({ ...draft, diagnosisYear: value })} />
          <label className="field">
            <span>单位</span>
            <select value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value as Unit })}>
              <option value="mmol/L">mmol/L</option>
              <option value="mg/dL">mg/dL</option>
            </select>
          </label>
          <NumberField label="低血糖阈值" value={draft.targetLow} step="0.1" onChange={(value) => setDraft({ ...draft, targetLow: value })} />
          <NumberField label="餐前/空腹上限" value={draft.fastingHigh} step="0.1" onChange={(value) => setDraft({ ...draft, fastingHigh: value })} />
          <NumberField label="餐后上限" value={draft.afterMealHigh} step="0.1" onChange={(value) => setDraft({ ...draft, afterMealHigh: value })} />
          <NumberField label="随机/睡前上限" value={draft.randomHigh} step="0.1" onChange={(value) => setDraft({ ...draft, randomHigh: value })} />
          <TextField label="A1C 目标" value={draft.a1cGoal} onChange={(value) => setDraft({ ...draft, a1cGoal: value })} />
          <TextField label="主治医生" value={draft.doctorName} onChange={(value) => setDraft({ ...draft, doctorName: value })} />
          <TextField label="紧急联系人" value={draft.emergencyContact} onChange={(value) => setDraft({ ...draft, emergencyContact: value })} />
          <div className="form-actions full-span">
            <button className="primary-button" type="submit">
              <Save size={18} />
              保存设置
            </button>
          </div>
        </form>
      </section>

      <section className="surface danger-zone">
        <div className="section-heading">
          <div>
            <p className="eyebrow">数据管理</p>
            <h2>原型阶段的数据保存在当前浏览器</h2>
          </div>
        </div>
        <div className="button-row">
          <button className="secondary-button" type="button" onClick={onResetDemo}>
            <RotateCcw size={18} />
            恢复演示数据
          </button>
          <button className="danger-button" type="button" onClick={onClearData}>
            <Trash2 size={18} />
            清空本地数据
          </button>
        </div>
      </section>
    </div>
  );
}

function GlucoseForm({
  profile,
  onAdd,
  compact,
}: {
  profile: PatientProfile;
  onAdd: (entry: GlucoseEntry) => void;
  compact?: boolean;
}) {
  const [value, setValue] = useState("");
  const [at, setAt] = useState(localInputValue());
  const [scene, setScene] = useState(suggestScene());
  const [customScene, setCustomScene] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");

  const previewEntry: GlucoseEntry | undefined = value
    ? { id: "preview", at: isoFromLocalInput(at), value: Number(value), unit: profile.unit, scene: scene === "自定义" ? customScene || "自定义" : scene, symptoms: [], tags: [], note: "" }
    : undefined;
  const previewStatus = previewEntry ? classifyGlucose(previewEntry, profile) : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numeric = Number(value);
    if (!numeric || numeric <= 0) return;
    onAdd({
      id: id("g"),
      at: isoFromLocalInput(at),
      value: numeric,
      unit: profile.unit,
      scene: scene === "自定义" ? customScene || "自定义" : scene,
      symptoms: splitList(symptoms),
      tags: splitList(tags),
      note,
    });
    setValue("");
    setSymptoms("");
    setTags("");
    setNote("");
    setAt(localInputValue());
  }

  return (
    <form className={`entry-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <label className="field large-value">
          <span>血糖值</span>
          <input inputMode="decimal" min="0" onChange={(event) => setValue(event.target.value)} placeholder={profile.unit === "mmol/L" ? "例如 6.8" : "例如 122"} step="0.1" type="number" value={value} />
        </label>
        <label className="field">
          <span>时间</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <label className="field">
          <span>场景</span>
          <select value={scene} onChange={(event) => setScene(event.target.value)}>
            {sceneOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        {scene === "自定义" && <TextField label="自定义场景" value={customScene} onChange={setCustomScene} />}
        <TextField label="症状" placeholder="出汗、心慌、口渴" value={symptoms} onChange={setSymptoms} />
        <TextField label="标签" placeholder="熬夜、饮酒、主食偏多" value={tags} onChange={setTags} />
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="可记录可能原因、处理方式或医生关注点" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <div className={`status-pill ${previewStatus || ""}`}>
          {previewStatus ? statusLabel(previewStatus) : `单位 ${profile.unit}`}
        </div>
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存血糖
        </button>
      </div>
    </form>
  );
}

function MealForm({ onAdd, compact }: { onAdd: (entry: MealEntry) => void; compact?: boolean }) {
  const [at, setAt] = useState(localInputValue());
  const [mealType, setMealType] = useState("早餐");
  const [customMeal, setCustomMeal] = useState("");
  const [carbEstimate, setCarbEstimate] = useState("");
  const [staplePortion, setStaplePortion] = useState("");
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | undefined>();

  function readPhoto(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onAdd({
      id: id("meal"),
      at: isoFromLocalInput(at),
      mealType: mealType === "自定义" ? customMeal || "自定义餐次" : mealType,
      carbEstimate,
      staplePortion,
      photo,
      tags: splitList(tags),
      note,
    });
    setCarbEstimate("");
    setStaplePortion("");
    setTags("");
    setNote("");
    setPhoto(undefined);
    setAt(localInputValue());
  }

  return (
    <form className={`entry-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>餐次</span>
          <select value={mealType} onChange={(event) => setMealType(event.target.value)}>
            {mealOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        {mealType === "自定义" && <TextField label="自定义餐次" value={customMeal} onChange={setCustomMeal} />}
        <label className="field">
          <span>时间</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <TextField label="主食/份量" placeholder="米饭半碗、面条一碗" value={staplePortion} onChange={setStaplePortion} />
        <TextField label="碳水估计" placeholder="约 45g，可留空" value={carbEstimate} onChange={setCarbEstimate} />
        <TextField label="标签" placeholder="外食、油腻、甜饮、蔬菜较多" value={tags} onChange={setTags} />
        <label className="upload-field full-span">
          <input accept="image/*" capture="environment" onChange={(event) => readPhoto(event.target.files?.[0])} type="file" />
          <Upload size={18} />
          <span>{photo ? "已选择图片，可继续更换" : "上传或拍摄饮食图片"}</span>
        </label>
        {photo && <img alt="饮食预览" className="meal-preview" src={photo} />}
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="记录烹饪方式、进食速度、餐后活动等" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <span className="hint">图片会保存在当前浏览器，用于原型预览。</span>
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存饮食
        </button>
      </div>
    </form>
  );
}

function MedicationSection({
  plans,
  logs,
  onAddPlan,
  onAddLog,
}: {
  plans: MedicationPlan[];
  logs: MedicationLog[];
  onAddPlan: (entry: MedicationPlan) => void;
  onAddLog: (entry: MedicationLog) => void;
}) {
  return (
    <div className="medication-layout">
      <MedicationPlanForm onAdd={onAddPlan} />
      <div className="medication-list">
        {plans.map((plan) => {
          const recentLogs = logs.filter((log) => log.planId === plan.id).slice(0, 3);
          return (
            <div className="med-card" key={plan.id}>
              <div>
                <div className="med-card-title">
                  {plan.kind === "insulin" ? <Syringe size={18} /> : <Pill size={18} />}
                  <strong>{plan.name}</strong>
                </div>
                <p>{plan.dose} · {plan.schedule} · {plan.relation}</p>
                <span>{plan.times.join(" / ") || "未设定时间"}</span>
              </div>
              <div className="med-actions">
                <button type="button" onClick={() => onAddLog({ id: id("ml"), planId: plan.id, at: new Date().toISOString(), status: "taken", dose: plan.dose, note: "" })}>
                  <Check size={16} />
                  已服
                </button>
                <button type="button" onClick={() => onAddLog({ id: id("ml"), planId: plan.id, at: new Date().toISOString(), status: "missed", dose: plan.dose, note: "漏服" })}>
                  <X size={16} />
                  漏服
                </button>
              </div>
              {recentLogs.length > 0 && (
                <div className="mini-log">
                  {recentLogs.map((log) => (
                    <span key={log.id}>{formatDateTime(log.at)} · {log.status === "taken" ? "已服" : log.status === "missed" ? "漏服" : "延迟"}</span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {plans.length === 0 && <EmptyState text="还没有药物方案，先添加常用药或胰岛素。" />}
      </div>
    </div>
  );
}

function MedicationPlanForm({ onAdd }: { onAdd: (entry: MedicationPlan) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<MedicationPlan["kind"]>("oral");
  const [dose, setDose] = useState("");
  const [schedule, setSchedule] = useState("");
  const [times, setTimes] = useState("08:00");
  const [relation, setRelation] = useState("餐后");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    onAdd({
      id: id("med"),
      name,
      kind,
      dose,
      schedule,
      times: splitList(times),
      relation,
      startDate: dateKey(new Date()),
      active: true,
    });
    setName("");
    setDose("");
    setSchedule("");
    setTimes("08:00");
    setRelation("餐后");
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      <div className="form-grid">
        <TextField label="药物名称" placeholder="二甲双胍、胰岛素名称" value={name} onChange={setName} />
        <label className="field">
          <span>类型</span>
          <select value={kind} onChange={(event) => setKind(event.target.value as MedicationPlan["kind"])}>
            <option value="oral">口服药</option>
            <option value="insulin">胰岛素</option>
            <option value="injectable">其他注射药</option>
            <option value="other">其他</option>
          </select>
        </label>
        <TextField label="单次剂量" placeholder="0.5g、10U" value={dose} onChange={setDose} />
        <TextField label="频次" placeholder="每日 2 次" value={schedule} onChange={setSchedule} />
        <TextField label="提醒时间" placeholder="08:00,18:30" value={times} onChange={setTimes} />
        <TextField label="用药关系" placeholder="餐前、餐后、睡前" value={relation} onChange={setRelation} />
      </div>
      <div className="form-footer">
        <span className="hint">剂量调整请以医生医嘱为准。</span>
        <button className="primary-button" type="submit">
          <Plus size={18} />
          添加药物
        </button>
      </div>
    </form>
  );
}

function MedicationLogForm({
  plans,
  onAdd,
  compact,
}: {
  plans: MedicationPlan[];
  onAdd: (entry: MedicationLog) => void;
  compact?: boolean;
}) {
  const [planId, setPlanId] = useState(plans[0]?.id || "");
  const [at, setAt] = useState(localInputValue());
  const [status, setStatus] = useState<MedicationStatus>("taken");
  const [dose, setDose] = useState(plans[0]?.dose || "");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!planId && plans[0]) {
      setPlanId(plans[0].id);
      setDose(plans[0].dose);
    }
  }, [planId, plans]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!planId) return;
    onAdd({
      id: id("ml"),
      planId,
      at: isoFromLocalInput(at),
      status,
      dose,
      note,
    });
    setAt(localInputValue());
    setNote("");
  }

  if (plans.length === 0) {
    return <EmptyState text="请先在记录页添加药物方案。" />;
  }

  return (
    <form className={`entry-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>药物</span>
          <select value={planId} onChange={(event) => {
            const nextId = event.target.value;
            setPlanId(nextId);
            setDose(plans.find((plan) => plan.id === nextId)?.dose || "");
          }}>
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>状态</span>
          <select value={status} onChange={(event) => setStatus(event.target.value as MedicationStatus)}>
            <option value="taken">已服/已注射</option>
            <option value="delayed">延迟</option>
            <option value="missed">漏服</option>
          </select>
        </label>
        <TextField label="实际剂量" value={dose} onChange={setDose} />
        <label className="field">
          <span>时间</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="例如注射部位、延迟原因、漏服原因" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存用药
        </button>
      </div>
    </form>
  );
}

function ExerciseForm({
  profile,
  onAdd,
  compact,
}: {
  profile: PatientProfile;
  onAdd: (entry: ExerciseEntry) => void;
  compact?: boolean;
}) {
  const [at, setAt] = useState(localInputValue());
  const [type, setType] = useState("散步");
  const [customType, setCustomType] = useState("");
  const [duration, setDuration] = useState(30);
  const [intensity, setIntensity] = useState("轻度");
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [note, setNote] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onAdd({
      id: id("ex"),
      at: isoFromLocalInput(at),
      type: type === "自定义" ? customType || "自定义运动" : type,
      duration: Number(duration),
      intensity,
      glucoseBefore: before ? Number(before) : undefined,
      glucoseAfter: after ? Number(after) : undefined,
      note,
    });
    setDuration(30);
    setBefore("");
    setAfter("");
    setNote("");
    setAt(localInputValue());
  }

  return (
    <form className={`entry-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>运动类型</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            {exerciseOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        {type === "自定义" && <TextField label="自定义运动" value={customType} onChange={setCustomType} />}
        <NumberField label="时长 分钟" value={duration} onChange={setDuration} />
        <label className="field">
          <span>强度</span>
          <select value={intensity} onChange={(event) => setIntensity(event.target.value)}>
            <option>轻度</option>
            <option>中等</option>
            <option>较高</option>
          </select>
        </label>
        <label className="field">
          <span>时间</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <TextField label={`运动前血糖 ${profile.unit}`} value={before} onChange={setBefore} />
        <TextField label={`运动后血糖 ${profile.unit}`} value={after} onChange={setAfter} />
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="可记录补食、低血糖症状、运动环境" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存运动
        </button>
      </div>
    </form>
  );
}

function EventForm({
  profile,
  onAdd,
  compact,
}: {
  profile: PatientProfile;
  onAdd: (entry: EventEntry) => void;
  compact?: boolean;
}) {
  const [at, setAt] = useState(localInputValue());
  const [type, setType] = useState("低血糖");
  const [customType, setCustomType] = useState("");
  const [severity, setSeverity] = useState("轻");
  const [glucose, setGlucose] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [action, setAction] = useState("");
  const [recheckAt, setRecheckAt] = useState(localInputValue(new Date(Date.now() + 15 * 60 * 1000)));
  const [recheckResult, setRecheckResult] = useState("");
  const [note, setNote] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onAdd({
      id: id("ev"),
      at: isoFromLocalInput(at),
      type: type === "自定义" ? customType || "自定义事件" : type,
      severity,
      glucose: glucose ? Number(glucose) : undefined,
      symptoms,
      action,
      recheckAt: recheckAt ? isoFromLocalInput(recheckAt) : "",
      recheckResult,
      note,
    });
    setSymptoms("");
    setAction("");
    setRecheckResult("");
    setNote("");
    setAt(localInputValue());
  }

  return (
    <form className={`entry-form ${compact ? "compact" : ""}`} onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>事件类型</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            {eventOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        {type === "自定义" && <TextField label="自定义事件" value={customType} onChange={setCustomType} />}
        <label className="field">
          <span>严重程度</span>
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option>轻</option>
            <option>中</option>
            <option>重</option>
          </select>
        </label>
        <TextField label={`当时血糖 ${profile.unit}`} value={glucose} onChange={setGlucose} />
        <label className="field">
          <span>发生时间</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <TextField label="症状" placeholder="出汗、心慌、头晕、口渴" value={symptoms} onChange={setSymptoms} />
        <TextField label="处理方式" placeholder="补糖、饮水、休息、联系医生" value={action} onChange={setAction} />
        <label className="field">
          <span>复测提醒</span>
          <input onChange={(event) => setRecheckAt(event.target.value)} type="datetime-local" value={recheckAt} />
        </label>
        <TextField label="复测结果" placeholder={`例如 5.2 ${profile.unit}`} value={recheckResult} onChange={setRecheckResult} />
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="记录可能原因和后续需要问医生的问题" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <span className="hint">异常提醒只做记录辅助，紧急情况请及时就医。</span>
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存事件
        </button>
      </div>
    </form>
  );
}

function LabForm({ onAdd }: { onAdd: (entry: LabEntry) => void }) {
  const [at, setAt] = useState(localInputValue());
  const [type, setType] = useState("糖化血红蛋白 A1C");
  const [customType, setCustomType] = useState("");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState("%");
  const [goal, setGoal] = useState("");
  const [note, setNote] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.trim()) return;
    onAdd({
      id: id("lab"),
      at: isoFromLocalInput(at),
      type: type === "自定义" ? customType || "自定义检查" : type,
      value,
      unit,
      goal,
      note,
    });
    setValue("");
    setGoal("");
    setNote("");
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>项目</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            {labOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        {type === "自定义" && <TextField label="自定义项目" value={customType} onChange={setCustomType} />}
        <TextField label="结果" value={value} onChange={setValue} />
        <TextField label="单位" value={unit} onChange={setUnit} />
        <TextField label="目标/参考" value={goal} onChange={setGoal} />
        <label className="field">
          <span>日期</span>
          <input onChange={(event) => setAt(event.target.value)} type="datetime-local" value={at} />
        </label>
        <label className="field full-span">
          <span>备注</span>
          <textarea onChange={(event) => setNote(event.target.value)} placeholder="例如检查医院、医生建议、下次复查时间" value={note} />
        </label>
      </div>
      <div className="form-footer">
        <button className="primary-button" type="submit">
          <Save size={18} />
          保存检查
        </button>
      </div>
    </form>
  );
}

function MetricCard({
  icon,
  label,
  value,
  meta,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  meta: string;
  tone?: EntryStatus;
}) {
  return (
    <article className={`metric-card ${tone || ""}`}>
      <span className="metric-icon">{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <span>{meta}</span>
      </div>
    </article>
  );
}

function TimelinePanel({ timeline, title, emptyText }: { timeline: TimelineItem[]; title: string; emptyText: string }) {
  return (
    <section className="surface timeline-surface">
      <div className="section-heading">
        <div>
          <p className="eyebrow">时间线</p>
          <h2>{title}</h2>
        </div>
      </div>
      {timeline.length ? (
        <div className="timeline-list">
          {timeline.map((item) => (
            <article className={`timeline-item ${item.status || ""}`} key={`${item.kind}-${item.id}`}>
              <div className="timeline-icon">{item.icon}</div>
              <div>
                <time>{formatDateTime(item.at)}</time>
                <strong>{item.title}</strong>
                <p>{item.detail || item.kind}</p>
                {item.image && <img alt="饮食记录" className="timeline-image" src={item.image} />}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState text={emptyText} />
      )}
    </section>
  );
}

function RecordList<T extends { id: string }>({
  title,
  items,
  render,
  onRemove,
}: {
  title: string;
  items: T[];
  render: (entry: T) => string;
  onRemove: (entry: T) => void;
}) {
  return (
    <section className="surface record-list">
      <h3>{title}</h3>
      {items.length ? (
        <div>
          {items.slice(0, 6).map((entry) => (
            <div className="record-row" key={entry.id}>
              <span>{render(entry)}</span>
              <button className="ghost-icon" title="删除" type="button" onClick={() => onRemove(entry)}>
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="暂无记录。" />
      )}
    </section>
  );
}

function ReportBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface report-block">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input onChange={(event) => onChange(event.target.value)} placeholder={placeholder} type="text" value={value} />
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = "1",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input onChange={(event) => onChange(Number(event.target.value))} step={step} type="number" value={value} />
    </label>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="empty-state">
      <ClipboardList size={24} />
      <span>{text}</span>
    </div>
  );
}

function splitList(value: string) {
  return value
    .split(/[,，、/]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function suggestScene() {
  const hour = new Date().getHours();
  if (hour < 6) return "夜间";
  if (hour < 9) return "空腹";
  if (hour < 11) return "早餐后2小时";
  if (hour < 13) return "午餐前";
  if (hour < 16) return "午餐后2小时";
  if (hour < 19) return "晚餐前";
  if (hour < 22) return "晚餐后2小时";
  return "睡前";
}

export default App;
