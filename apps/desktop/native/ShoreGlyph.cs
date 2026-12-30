// Black Shores. Find one visible glyph without exporting an editor's value.
// The helper has no network, persistence, keyboard, clipboard or input APIs.
// All coordinates are physical pixels. Stdout contains at most one ink mask.
using System;
using System.Linq;
using System.Drawing;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Windows.Automation;
using System.Windows.Automation.Text;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Rectangle = System.Drawing.Rectangle;
using Bitmap = System.Drawing.Bitmap;
using Point = System.Drawing.Point;
using PixelFormat = System.Drawing.Imaging.PixelFormat;
using UPoint = System.Windows.Point;

internal static class ShoreGlyph {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [StructLayout(LayoutKind.Sequential)] struct GuiInfo {
    public int size,flags; public IntPtr active,focus,capture,owner,move,caret;
    public int left,top,right,bottom;
  }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(int thread,ref GuiInfo info);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,System.Text.StringBuilder name,int length);
  [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr h,int index);
  static bool NativePassword(){
    var info=new GuiInfo{size=Marshal.SizeOf(typeof(GuiInfo))};
    if(!GetGUIThreadInfo(0,ref info)||info.focus==IntPtr.Zero)return false;
    var cls=new System.Text.StringBuilder(128);
    GetClassName(info.focus,cls,cls.Capacity);
    return cls.ToString().IndexOf("EDIT",StringComparison.OrdinalIgnoreCase)>=0 &&
      (GetWindowLongPtr(info.focus,-16).ToInt64()&0x20)!=0;
  }
  static Rectangle area;
  static Point anchor;
  static double scale;
  static IntPtr foreground;
  static byte[] pixels;
  static int minReach, maxReach, turn;
  static Rectangle exclude;
  static HashSet<Rectangle> seen = new HashSet<Rectangle>();
  const int CHANNELS = 4;
  const int Limit = 96;

  static bool Protected(AutomationElement el) {
    if (el == null) return false;
    try {
      if (el.Current.IsPassword) return true;
      var parent = TreeWalker.ControlViewWalker.GetParent(el);
      return parent != null && parent.Current.IsPassword;
    } catch { return true; }
  }
  static byte[] Capture(Rectangle r) {
    using (var bmp = new Bitmap(r.Width,r.Height,PixelFormat.Format32bppArgb)) {
      using(var g = Graphics.FromImage(bmp))
        g.CopyFromScreen(r.Location, Point.Empty,r.Size,CopyPixelOperation.SourceCopy);
      var data = bmp.LockBits(new Rectangle(0,0,r.Width,r.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      try {
        var raw = new byte[r.Width*r.Height*CHANNELS];
        Marshal.Copy(data.Scan0,raw,0,raw.Length);
        return raw;
      } finally { bmp.UnlockBits(data); }
    }
  }
  static double Dist(Rectangle r) {
    double dx = r.Left+r.Width*.5-anchor.X,dy = r.Top+r.Height*.5-anchor.Y;
    return Math.Sqrt(dx*dx+dy*dy);
  }
  static void Add(List<Rectangle> list,Rectangle r) {
    if (r.Height < 7*scale || r.Width < 3 || r.Width > 220*scale || r.Height > Math.Min(72*scale,Limit-6)) return;
    if (r.Left<area.Left+3 || r.Top<area.Top+3 || r.Right>=area.Right-3 || r.Bottom>=area.Bottom-3) return;
    if (!exclude.IsEmpty&&exclude.IntersectsWith(r))return;
    if (Dist(r) > maxReach+Math.Min(80,r.Width) || Dist(r) < minReach-20) return;
    if(seen.Add(r))list.Add(r);
  }
  // The Windows OCR component supplies only candidate rectangles. Its text
  // properties are deliberately never read. No external recognition service.
  static List<Rectangle> Optical() {
    var candidates = new List<Rectangle>();
    var engine=OcrEngine.TryCreateFromUserProfileLanguages();
    if (engine==null) {
      var lang=OcrEngine.AvailableRecognizerLanguages.FirstOrDefault();
      if(lang==null) return candidates;
      engine=OcrEngine.TryCreateFromLanguage(lang);
    }
    using(var bmp=SoftwareBitmap.CreateCopyFromBuffer(pixels.AsBuffer(),BitmapPixelFormat.Bgra8,
             area.Width,area.Height,BitmapAlphaMode.Ignore)) {
      var result = engine.RecognizeAsync(bmp).AsTask().GetAwaiter().GetResult();
      foreach(var line in result.Lines)foreach(var word in line.Words) {
        var b=word.BoundingRect;
        Add(candidates,Rectangle.FromLTRB(area.Left+(int)Math.Floor(b.Left),area.Top+(int)Math.Floor(b.Top),
          area.Left+(int)Math.Ceiling(b.Right),area.Top+(int)Math.Ceiling(b.Bottom)));
      }
    }
    return candidates;
  }

  // UI Automation works even where no OCR language is installed. Walk only
  // a few visible points around the pet. Never call GetText or ValuePattern.
  static List<Rectangle> Accessible() {
    var candidates = new List<Rectangle>();
    for(int j=0;j<12 && candidates.Count<5;j++) {
      double angle=j*2.39996323;
      var rad=Math.Min(maxReach-12,minReach+(j%4+1)*30*scale);
      var pt=new Point(anchor.X+(int)(rad*Math.Cos(angle)),anchor.Y+(int)(rad*Math.Sin(angle)));
      if(!area.Contains(pt))continue;
      try {
        var pos=new UPoint(pt.X,pt.Y);
        var el=AutomationElement.FromPoint(pos);
        if (Protected(el))continue;
        for(int level=0;level<4 && el!=null;level++,el=TreeWalker.ControlViewWalker.GetParent(el)) {
          object raw;
          if(el.Current.IsPassword)break;
          if(!el.TryGetCurrentPattern(TextPattern.Pattern,out raw))continue;
          var range=((TextPattern)raw).RangeFromPoint(pos);
          if(range==null)break;
          range.ExpandToEnclosingUnit(TextUnit.Character);
          var rects=range.GetBoundingRectangles();
          if(rects.Length!=1)break;
          var b=rects[0];
          if(b.IsEmpty||b.Width>b.Height*1.7)break;
          Add(candidates,Rectangle.FromLTRB((int)Math.Floor(b.Left),(int)Math.Floor(b.Top),
            (int)Math.Ceiling(b.Right),(int)Math.Ceiling(b.Bottom)));
          break;
        }
      } catch { }
    }
    return candidates;
  }

  static int Rgb(int x,int y) {
    int i=((y-area.Top)*area.Width+(x-area.Left))*4;
    return (pixels[i+2]<<16)|(pixels[i+1]<<8)|pixels[i];
  }
  static int Diff(int a,int b) {
    return Math.Max(Math.Abs((a>>16)-(b>>16)),
      Math.Max(Math.Abs(((a>>8)&255)-((b>>8)&255)),Math.Abs((a&255)-(b&255))));
  }
  static int Channel(int orig,int bg,int alpha) {
    return Math.Max(0,Math.Min(255,bg+(orig-bg)*255/Math.Max(1,alpha)));
  }
  // Infer a flat paper colour from a two-pixel rim. Reject gradients,
  // artwork and crowded lines instead of cutting an arbitrary rectangle.
  static bool Lift(Rectangle word) {
    var outer=word;
    outer.Inflate(2,2);
    var hist=new Dictionary<int,int>();int count=0;
    for (int y=outer.Top;y<outer.Bottom;y++)for(int x=outer.Left;x<outer.Right;x++) {
      if(word.Contains(x,y))continue;
      int ink=Rgb(x,y),n;hist.TryGetValue(ink,out n);hist[ink]=n+1;count++;
    }
    int bg=hist.OrderByDescending(k=>k.Value).First().Key;
    if(hist.Where(k=>Diff(k.Key,bg)<12).Sum(k=>k.Value)<.41*count)return false;
    // Split wider OCR words at whitespace. Do not cut a ligature or a
    // multi-component CJK character when there is no clear separation.
    var parts=new List<Rectangle>();
    if(word.Width<=1.45*word.Height)parts.Add(word);
    else {
      int left=-1;
      for (int x=word.Left;x<=word.Right;x++) {
        bool filled=false;
        if(x<word.Right)for(int y=word.Top;y<word.Bottom;y++)
          if(Diff(Rgb(x,y),bg)>28){filled=true;break;}
        if(filled){if(left<0)left=x;}
        else if(left>=0){
          if(x-left>=word.Height*.24 && x-left<=word.Height*1.4)
            parts.Add(new Rectangle(left,word.Top,x-left,word.Height));
          left=-1;
        }
      }
    }
    foreach(var region in parts.OrderBy(r=>Dist(r))) {
      if (Dist(region)<minReach || Dist(region)>maxReach)continue;
      if(Extract(region,bg))return true;
    }
    return false;
  }
  static bool InkBand(Rectangle r,int bg,bool row,int index){
    int start=row?r.Left:r.Top,end=row?r.Right:r.Bottom;
    for(int k=start;k<end;k++)if(Diff(row?Rgb(k,index):Rgb(index,k),bg)>=38)return true;
    return false;
  }
  static Rectangle Complete(Rectangle cell,int bg){
    // Some recognizers box only the strongest connected component. Follow
    // the real row of ink up and down, including detached dots and radicals.
    var r=cell;
    int cap=Math.Min(22,(int)Math.Ceiling(8.5*scale));
    for(int step=-1;step<=1;step+=2){
      int last=step<0?r.Top:r.Bottom-1,space=0;
      for(int i=1;i<=cap;i++){
        int y=(step<0?cell.Top:cell.Bottom-1)+step*i;
        if(y<area.Top+2||y>=area.Bottom-2)break;
        if(InkBand(cell,bg,true,y)){last=y;space=0;}
        else if(++space>=Math.Max(3,Math.Ceiling(2.4*scale)))break;
      }
      r=step<0?Rectangle.FromLTRB(r.Left,last,r.Right,r.Bottom):Rectangle.FromLTRB(r.Left,r.Top,r.Right,last+1);
    }
    // The OCR engine places adjacent ideographs edge to edge. Extending
    // horizontally here could borrow a neighbour's radical.
    return r;
  }
  static bool Extract(Rectangle cell,int bg) {
    cell=Complete(cell,bg);
    int l=cell.Right,t=cell.Bottom,r=cell.Left,b=cell.Top,peak=0,solid=0;
    for(int y=cell.Top;y<cell.Bottom;y++)for(int x=cell.Left;x<cell.Right;x++) {
      int d=Diff(Rgb(x,y),bg);
      if(d<16)continue;
      if(d>55)solid++;
      peak=Math.Max(peak,d);
      l=Math.Min(l,x);t=Math.Min(t,y);r=Math.Max(r,x);b=Math.Max(b,y);
    }
    var ink=Rectangle.FromLTRB(l,t,r+1,b+1);
    if(ink.Height<6*scale||ink.Width<3||ink.Height>Limit||ink.Width>Limit||peak<58||
       ink.Width<ink.Height*.23||ink.Width>ink.Height*1.28||solid<ink.Width*ink.Height*.065||
       solid>ink.Width*ink.Height*.78)return false;
    // A safe lift requires a clear gap on all four sides. A busy backdrop
    // would leave visible seams and could move part of a neighbouring glyph.
    int edges=0,clear=0;
    for(int y=t-1;y<=b+1;y++)for(int x=l-1;x<=r+1;x++) {
      if(x!=l-1&&x!=r+1&&y!=t-1&&y!=b+1)continue;
      edges++;
      if(Diff(Rgb(x,y),bg)<18)clear++;
    }
    if(clear<.55*edges)return false;
    int paper=0;
    for(int x=l;x<=r;x++){
      if(Diff(Rgb(x,t-1),bg)<20)paper++;
      if(Diff(Rgb(x,b+1),bg)<20)paper++;
    }
    if(paper<ink.Width*1.56)return false;
    if(Protected(AutomationElement.FromPoint(new UPoint((l+r)/2,(t+b)/2))))return false;
    if(GetForegroundWindow()!=foreground)return false;
    var current=Capture(ink);
    var rgba=new byte[current.Length];
    int i=0,changed=0;
    for(int y=t;y<=b;y++)for(int x=l;x<=r;x++,i+=4) {
      int rgb=Rgb(x,y);
      int live=(current[i+2]<<16)|(current[i+1]<<8)|current[i];
      if(Diff(live,rgb)>10)changed++;
      int alpha=Math.Min(255,Diff(rgb,bg)*255/peak);
      if(alpha<10)continue;
      for(int k=0;k<3;k++){
        int shift=(2-k)*8;
        rgba[i+k]=(byte)Channel((rgb>>shift)&255,(bg>>shift)&255,alpha);
      }
      rgba[i+3]=(byte)alpha;
    }
    if(changed>ink.Width*ink.Height/50)return false;
    Console.WriteLine("{0} {1} {2} {3} {4} {5}",l,t,ink.Width,ink.Height,bg,Convert.ToBase64String(rgba));
    Array.Clear(rgba,0,rgba.Length);
    Array.Clear(current,0,current.Length);
    return true;
  }
  static bool Pick(List<Rectangle> candidates){
    // Vary the direction of successive pickups on an unchanged page.
    double angle=turn*2.39996323;
    return candidates.OrderBy(r=>Math.Abs(Dist(r)-minReach-(minReach<=25*scale?11:44)*scale)+
      (turn==0?0:0.32*((r.Left-anchor.X)*Math.Cos(angle)+(r.Top-anchor.Y)*Math.Sin(angle)))+
      Math.Max(0,13*scale-r.Height)*10+Math.Max(0,r.Width-r.Height*1.36)*.6).Take(40).Any(Lift);
  }
  [MTAThread]
  static int Main(string[] args) {
    try {
      try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{SetProcessDPIAware();}
      if(args.Length!=13)return 1;
      int[] a=Array.ConvertAll(args,Int32.Parse);
      if(a[12]>0)exclude=new Rectangle(a[10]-a[12],a[11]-a[12],a[12]*2,a[12]*2);
      turn=a[9];anchor=new Point(a[0],a[1]);
      area=new Rectangle(a[2],a[3],a[4],a[5]);
      scale=Math.Max(1,Math.Min(4,a[6]/100.0));
      minReach=Math.Max(10,a[7]);maxReach=Math.Min(1180,a[8]);
      if(area.Width<48||area.Height<48||area.Width>1320||area.Height>860||!area.Contains(anchor))return 1;
      foreground=GetForegroundWindow();
      if(foreground==IntPtr.Zero||NativePassword()||Protected(AutomationElement.FocusedElement))return 3;
      pixels=Capture(area);
      try{if(Pick(Optical()))return 0;}catch{}
      if(Pick(Accessible()))return 0;
      return 2;
    } catch {return 4;}
    finally {if(pixels!=null)Array.Clear(pixels,0,pixels.Length);}
  }
}

