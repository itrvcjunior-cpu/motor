# ทำความสะอาด Motor_Vehicle_Collisions.csv -> cleaned\Motor_Vehicle_Collisions_clean.csv
# ใช้งาน: powershell -File scripts\clean_collisions.ps1
# ไม่แก้ไฟล์ต้นฉบับ  ผลลัพธ์: ไฟล์ csv สะอาด + cleaning_log.txt
param(
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)
$in  = Join-Path $Root "Motor_Vehicle_Collisions.csv"
$out = Join-Path $Root "cleaned\Motor_Vehicle_Collisions_clean.csv"
$log = Join-Path $Root "cleaned\cleaning_log.txt"

$src = @'
using System;
using System.IO;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

public class Votes { public Dictionary<string,int> D = new Dictionary<string,int>(); public int Total; }

public static class Clean {
  static Regex WS = new Regex("\\s+", RegexOptions.Compiled);
  static Regex DIGITS = new Regex("^[0-9]+$", RegexOptions.Compiled);
  static Regex ZIP5 = new Regex("^[0-9]{5}$", RegexOptions.Compiled);

  static IEnumerable<List<string>> Rows(string path) {
    using (var r = new StreamReader(path)) {
      string line;
      while ((line = r.ReadLine()) != null) {
        if (line.Length == 0) continue;
        var f = new List<string>(); var sb = new StringBuilder(); bool q = false; int i = 0;
        while (true) {
          if (i >= line.Length) {
            if (q) { string n = r.ReadLine(); if (n == null) break; sb.Append('\n'); line = n; i = 0; continue; }
            break;
          }
          char c = line[i++];
          if (q) { if (c == '"') { if (i < line.Length && line[i] == '"') { sb.Append('"'); i++; } else q = false; } else sb.Append(c); }
          else { if (c == '"') q = true; else if (c == ',') { f.Add(sb.ToString()); sb.Clear(); } else sb.Append(c); }
        }
        f.Add(sb.ToString());
        yield return f;
      }
    }
  }

  static string Q(string s) {
    if (s.IndexOfAny(new char[] { ',', '"', '\n', '\r' }) >= 0) return "\"" + s.Replace("\"", "\"\"") + "\"";
    return s;
  }
  static string Sp(string s) { return WS.Replace(s.Trim(), " "); }
  static string Up(string s) { return Sp(s).ToUpperInvariant(); }

  static void Add(Dictionary<string,Votes> m, string k, string v) {
    Votes x; if (!m.TryGetValue(k, out x)) { x = new Votes(); m[k] = x; }
    int c; x.D.TryGetValue(v, out c); x.D[v] = c + 1; x.Total++;
  }
  // ทำนายค่าจากเพื่อนบ้าน: ต้องมีอย่างน้อย 3 โหวต (ไม่นับแถวตัวเองถ้า self != null) และเป็นเอกฉันท์
  static bool Predict(Dictionary<string,Votes> m, string k, string self, out string pred) {
    pred = null; Votes v; if (!m.TryGetValue(k, out v)) return false;
    int tot = v.Total; if (self != null) tot--;
    if (tot < 3) return false;
    string only = null;
    foreach (var kv in v.D) {
      int c = kv.Value; if (self != null && kv.Key == self) c--;
      if (c > 0) { if (only != null) return false; only = kv.Key; }
    }
    if (only == null) return false;
    pred = only; return true;
  }

  // 0=ไม่มีพิกัด 1=ใช้ได้ 2=(0,0) 3=นอกกรอบนิวยอร์ก 4=อ่านไม่ได้
  static int Coord(string a, string b, out double lat, out double lon) {
    lat = 0; lon = 0;
    if (a.Trim() == "" && b.Trim() == "") return 0;
    if (!double.TryParse(a, NumberStyles.Float, CultureInfo.InvariantCulture, out lat)) return 4;
    if (!double.TryParse(b, NumberStyles.Float, CultureInfo.InvariantCulture, out lon)) return 4;
    if (lat == 0 && lon == 0) return 2;
    if (lat < 40.4 || lat > 41.0 || lon < -74.35 || lon > -73.6) return 3;
    return 1;
  }
  static string Cell(double lat, double lon) {
    return ((int)Math.Floor(lat * 1000)).ToString() + "_" + ((int)Math.Floor(lon * 1000)).ToString();
  }

  static string Factor(string raw, Dictionary<string,string> fix, ref long digitFix, ref long caseFix) {
    string s = Sp(raw);
    if (s == "") return "";
    if (DIGITS.IsMatch(s)) { digitFix++; return "Unspecified"; }
    string k = s.ToLowerInvariant(); string c;
    if (fix.TryGetValue(k, out c)) { if (c != s) caseFix++; return c; }
    return s;
  }
  static string Vehicle(string raw, Dictionary<string,string> map) {
    string s = Up(raw); if (s == "") return "";
    string c; if (map.TryGetValue(s, out c)) return c; return s;
  }
  static void Inc(Dictionary<string,long> d, string k) { long c; d.TryGetValue(k, out c); d[k] = c + 1; }
  static string Pct(long a, long b) { return b == 0 ? "n/a" : (100.0 * a / b).ToString("F2") + "%"; }

  public static string Run(string inPath, string outPath) {
    var log = new StringBuilder();
    var fix = new Dictionary<string,string>();
    fix["illnes"] = "Illness";
    fix["illness"] = "Illness";
    fix["drugs (illegal)"] = "Drugs (Illegal)";
    fix["cell phone (hand-held)"] = "Cell Phone (hand-held)";
    var vmap = new Dictionary<string,string>();
    vmap["4 DR SEDAN"] = "SEDAN"; vmap["2 DR SEDAN"] = "SEDAN";
    vmap["SPORT UTILITY / STATION WAGON"] = "STATION WAGON/SPORT UTILITY VEHICLE";
    vmap["BIKE"] = "BICYCLE"; vmap["UNK"] = "UNKNOWN";
    // รหัสที่ต้นฉบับตัดคำไว้ (5 ตัวอักษร)
    vmap["PK"] = "PICK-UP TRUCK"; vmap["AMBUL"] = "AMBULANCE"; vmap["UNKNO"] = "UNKNOWN";
    vmap["E-SCO"] = "E-SCOOTER"; vmap["E-BIK"] = "E-BIKE"; vmap["FIRE"] = "FIRE TRUCK"; vmap["TRAIL"] = "TRAILER";

    // ---------- รอบที่ 1: สร้างตารางโหวต ----------
    var gridB = new Dictionary<string,Votes>();
    var gridZ = new Dictionary<string,Votes>();
    var street = new Dictionary<string,Votes>();
    long rowsIn = 0; bool first = true;
    foreach (var f in Rows(inPath)) {
      if (first) { first = false; continue; }
      if (f.Count != 29) throw new Exception("แถวที่คอลัมน์ไม่ครบ: " + rowsIn);
      rowsIn++;
      double la, lo; int cs = Coord(f[4], f[5], out la, out lo);
      string bor = Up(f[2]); string zip = f[3].Trim();
      if (cs == 1 && bor != "") Add(gridB, Cell(la, lo), bor);
      if (cs == 1 && ZIP5.IsMatch(zip)) Add(gridZ, Cell(la, lo), zip);
      string on = Up(f[7]), cr = Up(f[8]);
      if (bor != "" && on != "" && cr != "") Add(street, on + "|" + cr, bor);
    }
    log.AppendLine("แถวข้อมูลที่อ่านได้ (ไม่รวมหัวตาราง): " + rowsIn);
    log.AppendLine("เซลล์กริดเขต=" + gridB.Count + " เซลล์กริด ZIP=" + gridZ.Count + " คู่ถนน=" + street.Count);

    // ---------- รอบที่ 2: ทำความสะอาดและเขียนไฟล์ ----------
    string[] hdr = new string[] {
      "crash_date","crash_time","borough","zip_code","latitude","longitude",
      "on_street_name","cross_street_name","off_street_name",
      "persons_injured","persons_killed","pedestrians_injured","pedestrians_killed",
      "cyclists_injured","cyclists_killed","motorists_injured","motorists_killed",
      "contributing_factor_vehicle_1","contributing_factor_vehicle_2","contributing_factor_vehicle_3","contributing_factor_vehicle_4","contributing_factor_vehicle_5",
      "collision_id",
      "vehicle_type_code_1","vehicle_type_code_2","vehicle_type_code_3","vehicle_type_code_4","vehicle_type_code_5",
      "num_vehicles","borough_source","zip_source","coord_status","casualty_flag" };
    int N = hdr.Length;
    long[] empty = new long[N];
    long rowsOut = 0, badDate = 0;
    long bOrig = 0, bCoord = 0, bStreet = 0, bMiss = 0;
    long zOrig = 0, zCoord = 0, zMiss = 0, zInvalid = 0;
    long cOrig = 0, cZero = 0, cOut = 0, cMiss = 0, cUnread = 0;
    long injFill = 0, killFill = 0, mmInj = 0, mmKill = 0, injLess = 0, injMore = 0, f1Fill = 0, v1Fill = 0, digitFix = 0, caseFix = 0;
    long bKnown = 0, bPred = 0, bOk = 0, zKnown = 0, zPred = 0, zOk = 0, sKnown = 0, sPred = 0, sOk = 0;
    var factorCnt = new Dictionary<string,long>(); var vehCnt = new Dictionary<string,long>();
    var flagCnt = new Dictionary<string,long>();

    first = true;
    using (var w = new StreamWriter(outPath, false, new UTF8Encoding(false))) {
      w.NewLine = "\n";
      w.WriteLine(string.Join(",", hdr));
      foreach (var f in Rows(inPath)) {
        if (first) { first = false; continue; }
        string[] o = new string[N];
        DateTime d;
        if (DateTime.TryParseExact(f[0].Trim(), "MM/dd/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out d)) o[0] = d.ToString("yyyy-MM-dd"); else { o[0] = ""; badDate++; }
        TimeSpan t;
        if (TimeSpan.TryParse(f[1].Trim(), CultureInfo.InvariantCulture, out t)) o[1] = t.ToString("hh\\:mm"); else o[1] = "";

        // พิกัด
        double la, lo; int cs = Coord(f[4], f[5], out la, out lo);
        string cstat;
        if (cs == 1) { o[4] = f[4].Trim(); o[5] = f[5].Trim(); cstat = "original"; cOrig++; }
        else { o[4] = ""; o[5] = ""; if (cs == 0) { cstat = "missing"; cMiss++; } else { cstat = "invalid_removed"; if (cs == 2) cZero++; else if (cs == 3) cOut++; else cUnread++; } }
        o[31] = cstat;

        string on = Up(f[7]), cr = Up(f[8]);
        o[6] = on; o[7] = cr; o[8] = Up(f[9]);

        // เขต
        string bor = Up(f[2]); string key = (cs == 1) ? Cell(la, lo) : null; string pred;
        if (bor != "") {
          if (key != null) { bKnown++; if (Predict(gridB, key, bor, out pred)) { bPred++; if (pred == bor) bOk++; } }
          if (on != "" && cr != "") { sKnown++; if (Predict(street, on + "|" + cr, bor, out pred)) { sPred++; if (pred == bor) sOk++; } }
          o[2] = bor; o[29] = "original"; bOrig++;
        } else if (key != null && Predict(gridB, key, null, out pred)) { o[2] = pred; o[29] = "inferred_coords"; bCoord++; }
        else if (on != "" && cr != "" && Predict(street, on + "|" + cr, null, out pred)) { o[2] = pred; o[29] = "inferred_street"; bStreet++; }
        else { o[2] = ""; o[29] = "missing"; bMiss++; }

        // ZIP
        string zip = f[3].Trim();
        if (ZIP5.IsMatch(zip)) {
          if (key != null) { zKnown++; if (Predict(gridZ, key, zip, out pred)) { zPred++; if (pred == zip) zOk++; } }
          o[3] = zip; o[30] = "original"; zOrig++;
        } else {
          if (zip != "") zInvalid++;
          if (key != null && Predict(gridZ, key, null, out pred)) { o[3] = pred; o[30] = "inferred_coords"; zCoord++; }
          else { o[3] = ""; o[30] = (zip != "") ? "invalid_removed" : "missing"; zMiss++; }
        }

        // จำนวนผู้บาดเจ็บ/เสียชีวิต
        int[] p = new int[8]; bool ok = true;
        for (int i = 0; i < 8; i++) { if (!int.TryParse(f[10 + i].Trim(), out p[i])) ok = false; }
        string flag = "OK";
        int pi = 0, pk = 0;
        string sInj = f[10].Trim(), sKill = f[11].Trim();
        if (ok || (f[12].Trim() != "" && f[14].Trim() != "" && f[16].Trim() != "")) {
          int sumI = p[2] + p[4] + p[6], sumK = p[3] + p[5] + p[7];
          bool hasI = int.TryParse(sInj, out pi), hasK = int.TryParse(sKill, out pk);
          if (!hasI) { sInj = sumI.ToString(); injFill++; flag = "FILLED"; } else if (pi != sumI) { mmInj++; flag = "MISMATCH"; if (pi < sumI) injLess++; else injMore++; }
          if (!hasK) { sKill = sumK.ToString(); killFill++; if (flag == "OK") flag = "FILLED"; } else if (pk != sumK) { mmKill++; flag = "MISMATCH"; }
        }
        o[9] = sInj; o[10] = sKill; o[11] = f[12].Trim(); o[12] = f[13].Trim(); o[13] = f[14].Trim(); o[14] = f[15].Trim(); o[15] = f[16].Trim(); o[16] = f[17].Trim();
        o[32] = flag; Inc(flagCnt, flag);

        // ปัจจัย
        for (int i = 0; i < 5; i++) {
          string v = Factor(f[18 + i], fix, ref digitFix, ref caseFix);
          if (i == 0 && v == "") { v = "Unspecified"; f1Fill++; }
          o[17 + i] = v; if (v != "") Inc(factorCnt, v);
        }
        o[22] = f[23].Trim();
        // ประเภทรถ
        int nveh = 0;
        for (int i = 0; i < 5; i++) {
          string v = Vehicle(f[24 + i], vmap);
          if (v != "") nveh++;
          if (i == 0 && v == "") { v = "UNKNOWN"; v1Fill++; }
          o[23 + i] = v; if (v != "") Inc(vehCnt, v);
        }
        o[28] = nveh.ToString();

        var sb = new StringBuilder();
        for (int i = 0; i < N; i++) { if (o[i] == "") empty[i]++; if (i > 0) sb.Append(','); sb.Append(Q(o[i])); }
        w.WriteLine(sb.ToString());
        rowsOut++;
      }
    }

    log.AppendLine("แถวที่เขียน: " + rowsOut + (rowsOut == rowsIn ? " (เท่ากับต้นฉบับ)" : " (!! ไม่เท่ากับต้นฉบับ)"));
    log.AppendLine("วันที่อ่านไม่ได้: " + badDate);
    log.AppendLine("--- พิกัด: original=" + cOrig + " missing=" + cMiss + " ลบ(0,0)=" + cZero + " ลบนอกกรอบ=" + cOut + " ลบอ่านไม่ได้=" + cUnread);
    log.AppendLine("--- เขต: original=" + bOrig + " inferred_coords=" + bCoord + " inferred_street=" + bStreet + " missing=" + bMiss);
    log.AppendLine("--- ZIP: original=" + zOrig + " inferred_coords=" + zCoord + " ว่างหลังกู้=" + zMiss + " (รูปแบบผิดที่ถูกลบ/ทดแทน=" + zInvalid + ")");
    log.AppendLine("--- ความแม่นยำการกู้คืน (ทดสอบกับแถวที่รู้ค่าจริง โดยไม่นับแถวตัวเอง)");
    log.AppendLine("เขตจากพิกัด: ทำนายได้ " + bPred + "/" + bKnown + " (" + Pct(bPred, bKnown) + ") ถูก " + bOk + " (" + Pct(bOk, bPred) + ")");
    log.AppendLine("เขตจากชื่อถนน: ทำนายได้ " + sPred + "/" + sKnown + " (" + Pct(sPred, sKnown) + ") ถูก " + sOk + " (" + Pct(sOk, sPred) + ")");
    log.AppendLine("ZIP จากพิกัด: ทำนายได้ " + zPred + "/" + zKnown + " (" + Pct(zPred, zKnown) + ") ถูก " + zOk + " (" + Pct(zOk, zPred) + ")");
    log.AppendLine("--- จำนวนผู้บาดเจ็บ/เสียชีวิต: เติม injured=" + injFill + " เติม killed=" + killFill + " ไม่ตรง injured=" + mmInj + " (รวม<ผลรวมย่อย " + injLess + ", รวม>ผลรวมย่อย " + injMore + ") ไม่ตรง killed=" + mmKill);
    foreach (var kv in flagCnt) log.AppendLine("casualty_flag " + kv.Key + ": " + kv.Value);
    log.AppendLine("--- ปัจจัย: เติม Unspecified ใน factor 1=" + f1Fill + " ค่าเป็นตัวเลขล้วน->Unspecified=" + digitFix + " แก้การสะกด/ตัวพิมพ์=" + caseFix);
    log.AppendLine("--- ประเภทรถ: เติม UNKNOWN ใน vehicle 1=" + v1Fill);
    log.AppendLine("--- ค่าว่างหลังทำความสะอาด");
    for (int i = 0; i < N; i++) log.AppendLine(hdr[i] + ": " + empty[i] + " (" + Pct(empty[i], rowsOut) + ")");
    log.AppendLine("--- ค่าที่ต่างกัน: factor=" + factorCnt.Count + " vehicle_type=" + vehCnt.Count);
    var fl = new List<KeyValuePair<string,long>>(factorCnt); fl.Sort((a, b) => b.Value.CompareTo(a.Value));
    log.AppendLine("--- contributing factor ทั้งหมด");
    foreach (var kv in fl) log.AppendLine(kv.Key + ": " + kv.Value);
    var vl = new List<KeyValuePair<string,long>>(vehCnt); vl.Sort((a, b) => b.Value.CompareTo(a.Value));
    log.AppendLine("--- vehicle type 60 อันดับแรก");
    for (int i = 0; i < Math.Min(60, vl.Count); i++) log.AppendLine(vl[i].Key + ": " + vl[i].Value);
    return log.ToString();
  }
}
'@
Add-Type -TypeDefinition $src -Language CSharp
$res = [Clean]::Run($in, $out)
$res | Out-File $log -Encoding utf8
$res
