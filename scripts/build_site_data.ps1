# สร้างข้อมูลหลายมิติสำหรับเว็บแดชบอร์ด -> docs\data\*.js
# ใช้งาน: powershell -File scripts\build_site_data.ps1
param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$in  = Join-Path $Root "cleaned\Motor_Vehicle_Collisions_clean.csv"
$out = Join-Path $Root "docs\data"
New-Item -ItemType Directory -Force $out | Out-Null

$src = @'
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

public static class Cube {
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
  static void Add(Dictionary<string,long[]> d, string k, int n, params long[] v) {
    long[] a; if (!d.TryGetValue(k, out a)) { a = new long[n]; d[k] = a; }
    for (int i = 0; i < n; i++) a[i] += v[i];
  }
  static string Js(string s) { return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }
  static string Join(IEnumerable<long> v) { return string.Join(",", v.Select(x => x.ToString(CultureInfo.InvariantCulture))); }

  public static string Run(string path, string outDir) {
    string[] B = { "BROOKLYN", "QUEENS", "MANHATTAN", "BRONX", "STATEN ISLAND", "UNKNOWN" };
    string[] MODES = { "E-BIKE", "E-SCOOTER", "BICYCLE", "MOTORCYCLE", "TAXI", "BUS" };
    var trend = new Dictionary<string,long[]>(); var time = new Dictionary<string,long[]>();
    var fac = new Dictionary<string,long[]>(); var veh = new Dictionary<string,long[]>();
    var modes = new Dictionary<string,long[]>(); var cells = new Dictionary<string,long[]>();
    long rows = 0, withCoord = 0; bool first = true;
    foreach (var f in Rows(path)) {
      if (first) { first = false; continue; }
      rows++;
      int y = int.Parse(f[0].Substring(0, 4)), m = int.Parse(f[0].Substring(5, 2));
      DateTime dt = DateTime.ParseExact(f[0], "yyyy-MM-dd", CultureInfo.InvariantCulture);
      int dow = (int)dt.DayOfWeek, hr = int.Parse(f[1].Substring(0, 2));
      int b = Array.IndexOf(B, f[2] == "" ? "UNKNOWN" : f[2]); if (b < 0) b = 5;
      long inj = long.Parse(f[9]), kill = long.Parse(f[10]), pk = long.Parse(f[12]), ck = long.Parse(f[14]), mk = long.Parse(f[16]);
      long ic = inj > 0 ? 1 : 0;
      Add(trend, y + "|" + m + "|" + b, 7, 1, ic, inj, kill, pk, ck, mk);
      Add(time, y + "|" + b + "|" + dow + "|" + hr, 3, 1, ic, kill);
      Add(fac, y + "|" + b + "|" + f[17], 3, 1, ic, kill);
      Add(veh, y + "|" + b + "|" + f[23], 3, 1, ic, kill);
      for (int mi = 0; mi < MODES.Length; mi++) {
        for (int j = 23; j < 28; j++) if (f[j] == MODES[mi]) { Add(modes, y + "|" + b + "|" + mi, 1, 1); break; }
      }
      if (f[31] == "original" && f[4] != "") {
        double la = double.Parse(f[4], CultureInfo.InvariantCulture), lo = double.Parse(f[5], CultureInfo.InvariantCulture);
        int li = (int)Math.Floor(la / 0.003), oi = (int)Math.Floor(lo / 0.004);
        long pre = y <= 2019 ? 1 : 0, post = 1 - pre;
        Add(cells, li + "|" + oi, 8, pre, post, pre * kill, post * kill, pre * (pk + ck), post * (pk + ck), pre * ic, post * ic);
        withCoord++;
      }
    }
    Directory.CreateDirectory(outDir);
    var log = new StringBuilder(); log.AppendLine("rows=" + rows + " withCoord=" + withCoord);
    var o = new StringBuilder();
    o.Append("window.D=window.D||{};\n");
    o.Append("D.boroughs=[" + string.Join(",", B.Select(Js)) + "];\n");
    o.Append("D.modes=[" + string.Join(",", MODES.Select(Js)) + "];\n");
    // trend
    o.Append("D.trend={cols:[\"y\",\"m\",\"b\",\"n\",\"ic\",\"inj\",\"k\",\"pk\",\"ck\",\"mk\"],rows:[");
    o.Append(string.Join(",", trend.OrderBy(kv => kv.Key).Select(kv => "[" + kv.Key.Replace('|', ',') + "," + Join(kv.Value) + "]"))); o.Append("]};\n");
    // time
    o.Append("D.time={cols:[\"y\",\"b\",\"dow\",\"h\",\"n\",\"ic\",\"k\"],rows:[");
    o.Append(string.Join(",", time.OrderBy(kv => kv.Key).Select(kv => "[" + kv.Key.Replace('|', ',') + "," + Join(kv.Value) + "]"))); o.Append("]};\n");
    // factor / vehicle: top 30 + OTHER
    Func<Dictionary<string,long[]>, string, string> reduce = (d, name) => {
      var tot = new Dictionary<string,long>();
      foreach (var kv in d) { string nm = kv.Key.Substring(kv.Key.IndexOf('|', kv.Key.IndexOf('|') + 1) + 1); long c; tot.TryGetValue(nm, out c); tot[nm] = c + kv.Value[0]; }
      var top = tot.OrderByDescending(x => x.Value).Take(30).Select(x => x.Key).ToList();
      var red = new Dictionary<string,long[]>();
      foreach (var kv in d) {
        string[] p = kv.Key.Split(new char[] { '|' }, 3); int idx = top.IndexOf(p[2]); if (idx < 0) idx = top.Count;
        Add(red, p[0] + "|" + p[1] + "|" + idx, 3, kv.Value[0], kv.Value[1], kv.Value[2]);
      }
      var s = new StringBuilder();
      s.Append("D." + name + "={names:[" + string.Join(",", top.Select(Js)) + ",\"OTHER\"],cols:[\"y\",\"b\",\"i\",\"n\",\"ic\",\"k\"],rows:[");
      s.Append(string.Join(",", red.OrderBy(kv => kv.Key).Select(kv => "[" + kv.Key.Replace('|', ',') + "," + Join(kv.Value) + "]"))); s.Append("]};\n");
      log.AppendLine(name + ": distinct=" + tot.Count + " kept=" + top.Count + " rows=" + red.Count);
      return s.ToString();
    };
    o.Append(reduce(fac, "factor")); o.Append(reduce(veh, "vehicle"));
    o.Append("D.modeCube={cols:[\"y\",\"b\",\"mode\",\"n\"],rows:[");
    o.Append(string.Join(",", modes.OrderBy(kv => kv.Key).Select(kv => "[" + kv.Key.Replace('|', ',') + "," + Join(kv.Value) + "]"))); o.Append("]};\n");
    File.WriteAllText(Path.Combine(outDir, "cube.js"), o.ToString(), new UTF8Encoding(false));
    // map cells
    var mp = new StringBuilder();
    mp.Append("window.D=window.D||{};\nD.map={latStep:0.003,lonStep:0.004,cols:[\"li\",\"oi\",\"n_pre\",\"n_post\",\"k_pre\",\"k_post\",\"vk_pre\",\"vk_post\",\"ic_pre\",\"ic_post\"],rows:[");
    mp.Append(string.Join(",", cells.OrderBy(kv => kv.Key).Select(kv => "[" + kv.Key.Replace('|', ',') + "," + Join(kv.Value) + "]"))); mp.Append("]};\n");
    File.WriteAllText(Path.Combine(outDir, "map.js"), mp.ToString(), new UTF8Encoding(false));
    log.AppendLine("trend rows=" + trend.Count + " time rows=" + time.Count + " cells=" + cells.Count);
    return log.ToString();
  }
}
'@
Add-Type -TypeDefinition $src -Language CSharp -ReferencedAssemblies System.Core
[Cube]::Run($in, $out)
Get-ChildItem $out | Select-Object Name, Length
