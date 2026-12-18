// Person matte for a video, with Apple Vision (macOS 12+; "instance" needs macOS 14+).
// Ported from the AsterConsult Ep1 pipeline (ep1-counsellors/segment.swift).
//
// usage:
//   segment info <in>                                   -> prints "<width> <height> <fps> <duration>" (upright size)
//   segment <in> <person|instance> [startSec durSec]     -> raw 8-bit gray frames (upright size) on stdout, one per frame
//
// Frames are upright (the track's rotation is applied), so they line up with what ffmpeg decodes.
// A frame where Vision finds nobody repeats the previous matte; the count is printed on stderr as "empty <n>".
// Mattes are smoothed over time (weights 1-2-1 over three frames) except across a cut, found where the matte jumps,
// so a take join never shows a ghost of the previous take.
import Foundation
import AVFoundation
import Vision
import CoreImage
import CoreVideo

func fail(_ msg: String) -> Never {
  FileHandle.standardError.write(("error: " + msg + "\n").data(using: .utf8)!)
  exit(1)
}

let args = CommandLine.arguments
if args.count < 3 { fail("usage: segment info <in> | segment <in> <person|instance> [start dur]") }

func loadTrack(_ path: String) -> (AVURLAsset, AVAssetTrack) {
  let asset = AVURLAsset(url: URL(fileURLWithPath: path))
  guard let track = asset.tracks(withMediaType: .video).first else { fail("no video track in \(path)") }
  return (asset, track)
}

// Orientation of the stored frames relative to the upright picture.
func orientation(_ t: CGAffineTransform) -> CGImagePropertyOrientation {
  if t.a == 0 && t.b == 1 && t.c == -1 && t.d == 0 { return .right }
  if t.a == 0 && t.b == -1 && t.c == 1 && t.d == 0 { return .left }
  if t.a == -1 && t.d == -1 { return .down }
  return .up
}

func uprightSize(_ track: AVAssetTrack) -> (Int, Int) {
  let s = track.naturalSize.applying(track.preferredTransform)
  return (Int(abs(s.width).rounded()), Int(abs(s.height).rounded()))
}

if args[1] == "info" {
  let (asset, track) = loadTrack(args[2])
  let (w, h) = uprightSize(track)
  print("\(w) \(h) \(track.nominalFrameRate) \(CMTimeGetSeconds(asset.duration))")
  exit(0)
}

let (asset, track) = loadTrack(args[1])
let mode = args[2]
let start = args.count > 3 ? Double(args[3]) ?? 0 : 0
let dur = args.count > 4 ? Double(args[4]) ?? -1 : -1
let orient = orientation(track.preferredTransform)
let (W, H) = uprightSize(track)

guard let reader = try? AVAssetReader(asset: asset) else { fail("cannot read \(args[1])") }
if start > 0 || dur > 0 {
  let d = dur > 0 ? CMTime(seconds: dur, preferredTimescale: 600) : CMTimeSubtract(asset.duration, CMTime(seconds: start, preferredTimescale: 600))
  reader.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), duration: d)
}
let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
out.alwaysCopiesSampleData = false
reader.add(out)
reader.startReading()

let ctx = CIContext(options: [.workingColorSpace: NSNull()])
var buf = [UInt8](repeating: 0, count: W * H)
let gray = CGColorSpaceCreateDeviceGray()
let stdout = FileHandle.standardOutput
var empty = 0, frames = 0, cuts = 0

// --- temporal smoothing with cut detection (one frame of delay) ---
var prev: [UInt8]? = nil, cur: [UInt8]? = nil
var cutBefore = false // a cut between prev and cur
var outBuf = [UInt8](repeating: 0, count: W * H)

/// True when two mattes differ so much it must be a cut (more than 3 % of pixels flip).
func isCut(_ a: [UInt8], _ b: [UInt8]) -> Bool {
  var n = 0
  a.withUnsafeBufferPointer { pa in b.withUnsafeBufferPointer { pb in
    var i = 0
    while i < pa.count { if abs(Int(pa[i]) - Int(pb[i])) > 128 { n += 1 }; i += 4 }
  } }
  return Double(n) / Double(a.count / 4) > 0.03
}

func emit(_ p: [UInt8]?, _ c: [UInt8], _ n: [UInt8]?) {
  let pp = p ?? c, nn = n ?? c
  outBuf.withUnsafeMutableBufferPointer { o in pp.withUnsafeBufferPointer { a in c.withUnsafeBufferPointer { b in nn.withUnsafeBufferPointer { d in
    for i in 0..<o.count { o[i] = UInt8((Int(a[i]) + 2 * Int(b[i]) + Int(d[i]) + 2) >> 2) }
  } } } }
  stdout.write(Data(outBuf))
}

func push(_ m: [UInt8]) {
  guard let c = cur else { cur = m; return }
  let cutAfter = isCut(c, m)
  if cutAfter { cuts += 1 }
  emit(cutBefore ? nil : prev, c, cutAfter ? nil : m)
  prev = c; cur = m; cutBefore = cutAfter
}

let personReq = VNGeneratePersonSegmentationRequest()
personReq.qualityLevel = .accurate
personReq.outputPixelFormat = kCVPixelFormatType_OneComponent8

while let sb = out.copyNextSampleBuffer() {
  guard let pb = CMSampleBufferGetImageBuffer(sb) else { continue }
  frames += 1
  var mask: CIImage? = nil
  autoreleasepool {
    let h = orient == .up
      ? VNImageRequestHandler(cvPixelBuffer: pb, options: [:])
      : VNImageRequestHandler(cvPixelBuffer: pb, orientation: orient, options: [:])
    if mode == "instance" {
      if #available(macOS 14.0, *) {
        let r = VNGenerateForegroundInstanceMaskRequest()
        try? h.perform([r])
        if let o = r.results?.first, let m = try? o.generateScaledMaskForImage(forInstances: o.allInstances, from: h) {
          mask = CIImage(cvPixelBuffer: m)
        }
      } else { fail("instance mode needs macOS 14") }
    } else {
      try? h.perform([personReq])
      if let o = personReq.results?.first { mask = CIImage(cvPixelBuffer: o.pixelBuffer) }
    }
    if var m = mask {
      // Vision returns the mask in upright space; scale it to the upright frame size.
      m = m.transformed(by: CGAffineTransform(translationX: -m.extent.origin.x, y: -m.extent.origin.y))
      m = m.transformed(by: CGAffineTransform(scaleX: CGFloat(W) / m.extent.width, y: CGFloat(H) / m.extent.height))
      buf.withUnsafeMutableBytes { p in
        ctx.render(m, toBitmap: p.baseAddress!, rowBytes: W, bounds: CGRect(x: 0, y: 0, width: W, height: H), format: .L8, colorSpace: gray)
      }
    } else {
      empty += 1 // keep the previous matte rather than dropping the presenter for a frame
    }
  }
  push(buf)
}
if let c = cur { emit(cutBefore ? nil : prev, c, nil) }
if reader.status == .failed { fail("reading failed: \(reader.error?.localizedDescription ?? "?")") }
FileHandle.standardError.write("frames \(frames) empty \(empty) cuts \(cuts)\n".data(using: .utf8)!)
