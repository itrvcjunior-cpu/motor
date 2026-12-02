# สำรวจข้อมูล (EDA) จาก cleaned\Motor_Vehicle_Collisions_clean.csv -> cleaned\eda_results.txt
param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$in  = Join-Path $Root "cleaned\Motor_Vehicle_Collisions_clean.csv"
$out = Join-Path $Root "cleaned\eda_results.txt"

$src = @'
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

public class Agg { public long N, InjColl, Injured, Killed, PedK, CycK, MotK; }

public static class Eda {
  static IEnumerable<List<string>> Rows(string path) {
    using (var r = new StreamReader(path)) {
      string line;
      while ((line = r.ReadLine()) != null) {
        if (line.Length == 0) continue;
        var f = new List<string>(); var sb = new StringBuilder(); bool q = false; int i = 0;
        while (true) {
          if (i >= line.Length) { if (q) { string n = r.ReadLine(); if (n == null) break; sb.Append('\n'); line = n; i = 0; continue; } break; }
          char c = line[i++];
          if (q) { if (c == '"') { if (i < line.Length && line[i] == '"') { sb.Append('"'); i++; } else q = false; } else sb.Append(c); }
          else { if (c == '"') q = true; else if (c == ',') { f.Add(sb.ToString()); sb.Clear(); } else sb.Append(c); }
        }
        f.Add(sb.ToString());
        yield return f;
      }
    }
  }
  static Agg G(Dictionary<string,Agg> d, string k) { Agg a; if (!d.TryGetValue(k, out a)) { a = new Agg(); d[k] = a; } return a; }
  static void Put(Agg a, int inj, int kill, int pk, int ck, int mk) {
    a.N++; if (inj > 0) a.InjColl++; a.Injured += inj; a.Killed += kill; a.PedK += pk; a.CycK += ck; a.MotK += mk;
  }
  static void Inc(Dictionary<string,long> d, string k) { long c; d.TryGetValue(k, out c); d[k] = c + 1; }
  static string F(double x) { return x.ToString("F3", CultureInfo.InvariantCulture); }
  static string F1(double x) { return x.ToString("F1", CultureInfo.InvariantCulture); }
  static string P(long a, long b) { return b == 0 ? "n/a" : (100.0 * a / b).ToString("F2", CultureInfo.InvariantCulture); }

  static void AggTable(StringBuilder o, string title, Dictionary<string,Agg> d, IEnumerable<string> keys) {
    o.AppendLine("## " + title);
    o.AppendLine("key\tN\tinj_coll_pct\tinjured_per_coll\tkilled_total\tkilled_per_1000\tped_k\tcyc_k\tmot_k");
    foreach (var k in keys) {
      Agg a = d[k];
      o.AppendLine(k + "\t" + a.N + "\t" + P(a.InjColl, a.N) + "\t" + F((double)a.Injured / a.N) + "\t" + a.Killed + "\t" + F(1000.0 * a.Killed / a.N) + "\t" + a.PedK + "\t" + a.CycK + "\t" + a.MotK);
    }
    o.AppendLine();
  }

  // Cramer's V จากตารางไขว้ (เก็บ top-K ของแต่ละด้าน รวมที่เหลือเป็น OTHER)
  static string Cramer(Dictionary<string,long> pair, int k1, int k2) {
    var m1 = new Dictionary<string,long>(); var m2 = new Dictionary<string,long>();
    foreach (var kv in pair) { var p = kv.Key.Split('\t'); long c; m1.TryGetValue(p[0], out c); m1[p[0]] = c + kv.Value; m2.TryGetValue(p[1], out c); m2[p[1]] = c + kv.Value; }
    var t1 = new HashSet<string>(m1.OrderByDescending(x => x.Value).Take(k1).Select(x => x.Key));
    var t2 = new HashSet<string>(m2.OrderByDescending(x => x.Value).Take(k2).Select(x => x.Key));
    var tab = new Dictionary<string,double>(); var r = new Dictionary<string,double>(); var c2 = new Dictionary<string,double>(); double n = 0;
    foreach (var kv in pair) {
      var p = kv.Key.Split('\t'); string a = t1.Contains(p[0]) ? p[0] : "OTHER"; string b = t2.Contains(p[1]) ? p[1] : "OTHER";
      string key = a + "\t" + b; double v; tab.TryGetValue(key, out v); tab[key] = v + kv.Value;
      r.TryGetValue(a, out v); r[a] = v + kv.Value; c2.TryGetValue(b, out v); c2[b] = v + kv.Value; n += kv.Value;
    }
    double chi = 0;
    foreach (var a in r.Keys) foreach (var b in c2.Keys) {
      double o; tab.TryGetValue(a + "\t" + b, out o); double e = r[a] * c2[b] / n; chi += (o - e) * (o - e) / e;
    }
    int dfm = Math.Min(r.Count, c2.Count) - 1;
    return F(Math.Sqrt(chi / (n * dfm))) + " (chi2=" + chi.ToString("F0", CultureInfo.InvariantCulture) + ", n=" + n + ", ตาราง " + r.Count + "x" + c2.Count + ")";
  }

  public static string Run(string path) {
    var o = new StringBuilder();
    var year = new Dictionary<string,Agg>(); var month = new Dictionary<string,Agg>();
    var dowA = new Dictionary<string,Agg>(); var hourA = new Dictionary<string,Agg>(); var bor = new Dictionary<string,Agg>();
    var fac = new Dictionary<string,Agg>(); var veh = new Dictionary<string,Agg>(); var nv = new Dictionary<string,Agg>();
    var moy = new Dictionary<string,Agg>();
    var dq = new Dictionary<string,long[]>(); // year -> [n, borough ไม่ใช่ original, พิกัดไม่ใช่ original]
    var daily = new Dictionary<string,long>(); var minute = new long[60]; var injHist = new Dictionary<string,long>();
    var heat = new Dictionary<string,long>();
    var yrMode = new Dictionary<string,long>();
    var pB = new Dictionary<string,long>(); var pV = new Dictionary<string,long>(); var pBV = new Dictionary<string,long>();
    var pFI = new Dictionary<string,long>(); var pVI = new Dictionary<string,long>(); var pBI = new Dictionary<string,long>(); var pHI = new Dictionary<string,long>(); var pHF = new Dictionary<string,long>();
    var bigInj = new List<string>(); var bigKill = new List<string>();
    string[] modes = new string[] { "E-BIKE", "E-SCOOTER", "BICYCLE", "MOTORCYCLE", "TAXI", "BUS" };
    const int V = 8; double[] s = new double[V]; double[,] sp = new double[V, V]; double cn = 0;
    string[] vn = new string[] { "hour", "num_vehicles", "persons_injured", "persons_killed", "pedestrians_injured", "cyclists_injured", "motorists_injured", "injured_any" };
    long total = 0, midnight = 0, zeroVeh = 0; bool first = true;

    foreach (var f in Rows(path)) {
      if (first) { first = false; continue; }
      total++;
      string yr = f[0].Substring(0, 4); string ym = f[0].Substring(0, 7);
      DateTime dt = DateTime.ParseExact(f[0], "yyyy-MM-dd", CultureInfo.InvariantCulture);
      string dow = ((int)dt.DayOfWeek).ToString(); int hr = int.Parse(f[1].Substring(0, 2)); int mi = int.Parse(f[1].Substring(3, 2));
      int inj = int.Parse(f[9]), kill = int.Parse(f[10]);
      int pk = int.Parse(f[12]), ck = int.Parse(f[14]), mk = int.Parse(f[16]);
      int pi = int.Parse(f[11]), ci = int.Parse(f[13]), mi2 = int.Parse(f[15]);
      int nveh = int.Parse(f[28]);
      Put(G(year, yr), inj, kill, pk, ck, mk); Put(G(month, ym), inj, kill, pk, ck, mk);
      Put(G(dowA, dow), inj, kill, pk, ck, mk); Put(G(hourA, hr.ToString("D2")), inj, kill, pk, ck, mk);
      string b = f[2] == "" ? "(ว่าง)" : f[2]; Put(G(bor, b), inj, kill, pk, ck, mk);
      string fa = f[17]; Put(G(fac, fa), inj, kill, pk, ck, mk);
      string ve = f[23]; Put(G(veh, ve), inj, kill, pk, ck, mk);
      Put(G(nv, nveh.ToString()), inj, kill, pk, ck, mk);
      if (yr != "2012" && yr != "2023") Put(G(moy, dt.Month.ToString("D2")), inj, kill, pk, ck, mk);
      long[] d; if (!dq.TryGetValue(yr, out d)) { d = new long[3]; dq[yr] = d; }
      d[0]++; if (f[29] != "original") d[1]++; if (f[31] != "original") d[2]++;
      Inc(daily, f[0]); minute[mi]++; if (hr == 0 && mi == 0) midnight++;
      Inc(injHist, inj > 20 ? "21+" : inj.ToString());
      if (nveh == 0) zeroVeh++;
      Inc(heat, dow + "\t" + hr.ToString("D2"));
      for (int m = 0; m < modes.Length; m++) { for (int j = 23; j < 28; j++) if (f[j] == modes[m]) { Inc(yrMode, yr + "\t" + modes[m]); break; } }
      if (inj >= 10) bigInj.Add(f[22] + "\t" + f[0] + " " + f[1] + "\tinjured=" + inj + "\tkilled=" + kill + "\t" + b + "\t" + f[17] + "\t" + f[23] + "\tnum_vehicles=" + nveh + "\t" + f[32]);
      if (kill >= 3) bigKill.Add(f[22] + "\t" + f[0] + " " + f[1] + "\tinjured=" + inj + "\tkilled=" + kill + "\t" + b + "\t" + f[17] + "\t" + f[23] + "\tnum_vehicles=" + nveh + "\t" + f[32]);
      string ia = inj > 0 ? "injured" : "no_injury"; string hb = (hr / 4 * 4).ToString("D2") + "-" + (hr / 4 * 4 + 3).ToString("D2");
      if (f[2] != "") { Inc(pB, f[2] + "\t" + fa); Inc(pBV, f[2] + "\t" + ve); Inc(pBI, f[2] + "\t" + ia); }
      Inc(pV, ve + "\t" + fa); Inc(pFI, fa + "\t" + ia); Inc(pVI, ve + "\t" + ia); Inc(pHI, hb + "\t" + ia); Inc(pHF, hb + "\t" + fa);
      double[] x = new double[V] { hr, nveh, inj, kill, pi, ci, mi2, inj > 0 ? 1 : 0 };
      cn++; for (int i = 0; i < V; i++) { s[i] += x[i]; for (int j = 0; j < V; j++) sp[i, j] += x[i] * x[j]; }
    }
    o.AppendLine("# EDA results  rows=" + total + "  num_vehicles==0 rows=" + zeroVeh);
    o.AppendLine();
    AggTable(o, "A. รายปี", year, year.Keys.OrderBy(k => k));
    o.AppendLine("## A2. คุณภาพข้อมูลรายปี (% ของแถวที่ borough / พิกัดไม่ใช่ค่าเดิม)");
    o.AppendLine("year\tN\tborough_not_original_pct\tcoord_not_original_pct");
    foreach (var k in dq.Keys.OrderBy(k => k)) o.AppendLine(k + "\t" + dq[k][0] + "\t" + P(dq[k][1], dq[k][0]) + "\t" + P(dq[k][2], dq[k][0]));
    o.AppendLine();
    o.AppendLine("## B. จำนวนรายเดือน (year-month: N)");
    foreach (var k in month.Keys.OrderBy(k => k)) o.AppendLine(k + "\t" + month[k].N + "\t" + month[k].Injured + "\t" + month[k].Killed);
    o.AppendLine();
    AggTable(o, "C. เดือนของปี (เฉพาะปี 2013-2022)", moy, moy.Keys.OrderBy(k => k));
    AggTable(o, "D. วันในสัปดาห์ (0=อาทิตย์)", dowA, dowA.Keys.OrderBy(k => k));
    AggTable(o, "E. ชั่วโมง", hourA, hourA.Keys.OrderBy(k => k));
    AggTable(o, "F. เขต", bor, bor.Keys.OrderByDescending(k => bor[k].N));
    AggTable(o, "G. ปัจจัยคันที่ 1 (ทั้งหมด)", fac, fac.Keys.OrderByDescending(k => fac[k].N));
    AggTable(o, "H. ประเภทรถคันที่ 1 (30 อันดับ)", veh, veh.Keys.OrderByDescending(k => veh[k].N).Take(30));
    AggTable(o, "I. จำนวนรถที่เกี่ยวข้อง", nv, nv.Keys.OrderBy(k => k));
    o.AppendLine("## J. จำนวนเหตุที่รถประเภทนั้นเกี่ยวข้อง (ช่องใดก็ได้) รายปี");
    o.AppendLine("year\t" + string.Join("\t", modes));
    foreach (var k in year.Keys.OrderBy(k => k)) { var row = new List<string>(); row.Add(k); foreach (var m in modes) { long c; yrMode.TryGetValue(k + "\t" + m, out c); row.Add(c.ToString()); } o.AppendLine(string.Join("\t", row)); }
    o.AppendLine();
    o.AppendLine("## K. ค่าผิดปกติ");
    o.AppendLine("crash_time = 00:00 : " + midnight + " (" + P(midnight, total) + "%)  เทียบ 00:01 = " + minute[1] + ", 23:59 ไม่แสดงรวมนาที");
    o.AppendLine("นาทีของชั่วโมง (minute: N): " + string.Join(" ", Enumerable.Range(0, 60).Select(i => i + ":" + minute[i])));
    o.AppendLine("hist persons_injured: " + string.Join(" ", injHist.OrderBy(kv => kv.Key.Length).ThenBy(kv => kv.Key).Select(kv => kv.Key + "=" + kv.Value)));
    o.AppendLine("เหตุที่ผู้บาดเจ็บ>=10: " + bigInj.Count);
    foreach (var l in bigInj.Take(15)) o.AppendLine(l);
    o.AppendLine("เหตุที่ผู้เสียชีวิต>=3: " + bigKill.Count);
    foreach (var l in bigKill.Take(20)) o.AppendLine(l);
    o.AppendLine();
    // วันที่ผิดปกติ: robust z ภายในกลุ่ม (ปี, วันในสัปดาห์)
    var grp = new Dictionary<string,List<KeyValuePair<string,long>>>();
    foreach (var kv in daily) { DateTime t = DateTime.ParseExact(kv.Key, "yyyy-MM-dd", CultureInfo.InvariantCulture); string g = t.Year + "_" + (int)t.DayOfWeek; List<KeyValuePair<string,long>> l; if (!grp.TryGetValue(g, out l)) { l = new List<KeyValuePair<string,long>>(); grp[g] = l; } l.Add(kv); }
    var zs = new List<KeyValuePair<string,double>>();
    foreach (var g in grp) {
      if (g.Value.Count < 20) continue;
      var vals = g.Value.Select(x => (double)x.Value).OrderBy(x => x).ToList(); double med = vals[vals.Count / 2];
      var dev = vals.Select(x => Math.Abs(x - med)).OrderBy(x => x).ToList(); double mad = dev[dev.Count / 2]; if (mad == 0) continue;
      foreach (var kv in g.Value) zs.Add(new KeyValuePair<string,double>(kv.Key + "\tN=" + kv.Value + "\tmedian=" + med, 0.6745 * (kv.Value - med) / mad));
    }
    int nd = daily.Count;
    o.AppendLine("## L. วันที่ปริมาณผิดปกติ (robust z เทียบวันในสัปดาห์เดียวกันของปีเดียวกัน) จากทั้งหมด " + nd + " วัน; |z|>3.5 = " + zs.Count(x => Math.Abs(x.Value) > 3.5) + " วัน");
    o.AppendLine("--- สูงสุด 12 วัน");
    foreach (var kv in zs.OrderByDescending(x => x.Value).Take(12)) o.AppendLine(kv.Key + "\tz=" + F1(kv.Value));
    o.AppendLine("--- ต่ำสุด 15 วัน");
    foreach (var kv in zs.OrderBy(x => x.Value).Take(15)) o.AppendLine(kv.Key + "\tz=" + F1(kv.Value));
    o.AppendLine();
    o.AppendLine("## M. ตารางความร้อน วัน x ชั่วโมง (N)");
    o.AppendLine("dow\t" + string.Join("\t", Enumerable.Range(0, 24).Select(h => h.ToString("D2"))));
    for (int dd = 0; dd < 7; dd++) { var row = new List<string>(); row.Add(dd.ToString()); for (int h = 0; h < 24; h++) { long c; heat.TryGetValue(dd + "\t" + h.ToString("D2"), out c); row.Add(c.ToString()); } o.AppendLine(string.Join("\t", row)); }
    o.AppendLine();
    o.AppendLine("## N. สหสัมพันธ์เพียร์สัน (n=" + cn + ")");
    o.AppendLine("var\t" + string.Join("\t", vn));
    for (int i = 0; i < V; i++) {
      var row = new List<string>(); row.Add(vn[i]);
      for (int j = 0; j < V; j++) {
        double cov = sp[i, j] / cn - (s[i] / cn) * (s[j] / cn); double vi = sp[i, i] / cn - Math.Pow(s[i] / cn, 2); double vj = sp[j, j] / cn - Math.Pow(s[j] / cn, 2);
        row.Add(F(cov / Math.Sqrt(vi * vj)));
      }
      o.AppendLine(string.Join("\t", row));
    }
    o.AppendLine();
    o.AppendLine("## O. ความสัมพันธ์ตัวแปรเชิงหมวดหมู่ (Cramer's V; 0=ไม่สัมพันธ์ 1=สัมพันธ์สมบูรณ์)");
    o.AppendLine("เขต x ปัจจัย: " + Cramer(pB, 6, 15));
    o.AppendLine("เขต x ประเภทรถ: " + Cramer(pBV, 6, 15));
    o.AppendLine("ประเภทรถ x ปัจจัย: " + Cramer(pV, 15, 15));
    o.AppendLine("ช่วงเวลา(4 ชม.) x ปัจจัย: " + Cramer(pHF, 6, 15));
    o.AppendLine("ปัจจัย x มีผู้บาดเจ็บ: " + Cramer(pFI, 20, 2));
    o.AppendLine("ประเภทรถ x มีผู้บาดเจ็บ: " + Cramer(pVI, 15, 2));
    o.AppendLine("เขต x มีผู้บาดเจ็บ: " + Cramer(pBI, 6, 2));
    o.AppendLine("ช่วงเวลา(4 ชม.) x มีผู้บาดเจ็บ: " + Cramer(pHI, 6, 2));
    return o.ToString();
  }
}
'@
Add-Type -TypeDefinition $src -Language CSharp -ReferencedAssemblies System.Core
$res = [Eda]::Run($in)
[IO.File]::WriteAllText($out, $res, (New-Object Text.UTF8Encoding($true)))
"เสร็จ: $out"
