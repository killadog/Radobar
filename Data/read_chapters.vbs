On Error Resume Next
Dim fso, mp3Path, outPath
Set fso = CreateObject("Scripting.FileSystemObject")

If WScript.Arguments.Count < 1 Then WScript.Quit
Dim jobPath: jobPath = Trim(WScript.Arguments(0))
If jobPath = "" Or Not fso.FileExists(jobPath) Then WScript.Quit

Dim jStm: Set jStm = CreateObject("ADODB.Stream")
jStm.Type = 2: jStm.Charset = "utf-8": jStm.Open
jStm.LoadFromFile jobPath
Dim jobLines: jobLines = Split(Replace(jStm.ReadText(-1), vbCr, ""), vbLf)
jStm.Close
fso.DeleteFile jobPath, True

If UBound(jobLines) < 1 Then WScript.Quit
mp3Path = Trim(jobLines(0))
If Len(mp3Path) > 0 Then
  If AscW(Left(mp3Path, 1)) = 65279 Then mp3Path = Mid(mp3Path, 2)
End If
outPath = Trim(jobLines(1))
If mp3Path = "" Or outPath = "" Then WScript.Quit

If Not fso.FileExists(mp3Path) Then WriteUtf8 outPath, "NO_FILE": WScript.Quit

Dim sp: Set sp = CreateObject("SAPI.SpFileStream")
sp.Format.Type = 1
sp.Open mp3Path, 0, False

Dim hdrBytes: sp.Read hdrBytes, 10
If Err.Number <> 0 Or IsEmpty(hdrBytes) Then sp.Close: WriteUtf8 outPath, "ERR:" & Err.Description: WScript.Quit

Dim stm: Set stm = CreateObject("ADODB.Stream")
stm.Type = 1: stm.Open
stm.Write hdrBytes
stm.Position = 0
Dim hdr: hdr = stm.Read(-1)

If LenB(hdr) < 10 Or AscB(MidB(hdr, 1, 1)) <> 73 Or AscB(MidB(hdr, 2, 1)) <> 68 Or AscB(MidB(hdr, 3, 1)) <> 51 Then
  stm.Close: sp.Close: WriteUtf8 outPath, "NO_ID3": WScript.Quit
End If

Dim ver: ver = AscB(MidB(hdr, 4, 1))
Dim sz: sz = ((AscB(MidB(hdr, 7, 1)) And 127) * 2097152) + ((AscB(MidB(hdr, 8, 1)) And 127) * 16384) + ((AscB(MidB(hdr, 9, 1)) And 127) * 128) + (AscB(MidB(hdr, 10, 1)) And 127)

' Читаем весь ID3v2-блок (до 10 МБ), чтобы не обрезать CHAP после обложки APIC
Dim readLen: readLen = sz
If readLen > 10485760 Then readLen = 10485760
If readLen < 16 Then stm.Close: sp.Close: WriteUtf8 outPath, "NONE": WScript.Quit

Dim bodyBytes: sp.Read bodyBytes, readLen
sp.Close

stm.Position = 10
stm.Write bodyBytes
stm.Position = 0
Dim raw: raw = stm.Read(-1)
stm.Close

Dim n: n = LenB(raw)
Dim lim: lim = n: If (sz + 10) < lim Then lim = sz + 10

Dim chapSig: chapSig = ChrB(67) & ChrB(72) & ChrB(65) & ChrB(80)
Dim tit2Sig: tit2Sig = ChrB(84) & ChrB(73) & ChrB(84) & ChrB(50)
Dim searchPos: searchPos = 11

Dim outLines()
ReDim outLines(63)
Dim lineCount: lineCount = 0

Do While searchPos + 25 <= lim
  Dim p: p = InStrB(searchPos, raw, chapSig)
  If p = 0 Or p + 25 > lim Then Exit Do
  Dim fsz: fsz = ReadSize(raw, p + 4, ver)
  Dim fe: fe = p + 10 + fsz
  If fsz > 16 And fsz < 65536 And fe <= lim + 1 Then
    Dim q: q = p + 10
    Do While q < fe And AscB(MidB(raw, q, 1)) <> 0: q = q + 1: Loop
    q = q + 1
    If (q + 16) <= fe Then
      Dim ms: ms = (AscB(MidB(raw, q, 1)) * 16777216) + (AscB(MidB(raw, q + 1, 1)) * 65536) + (AscB(MidB(raw, q + 2, 1)) * 256) + AscB(MidB(raw, q + 3, 1))
      Dim title: title = ""
      Dim tp: tp = InStrB(q + 16, raw, tit2Sig)
      If tp > 0 And tp + 11 <= fe Then
        Dim ssz: ssz = ReadSize(raw, tp + 4, ver)
        If ssz <= 1 Or tp + 10 + ssz > fe + 1 Then
          ssz = (AscB(MidB(raw, tp + 4, 1)) * 16777216) + (AscB(MidB(raw, tp + 5, 1)) * 65536) + (AscB(MidB(raw, tp + 6, 1)) * 256) + AscB(MidB(raw, tp + 7, 1))
        End If
        If ssz > 1 And tp + 10 + ssz <= fe + 1 Then
          title = DecodeTextFast(raw, tp + 10, ssz)
        End If
      End If
      If lineCount > UBound(outLines) Then ReDim Preserve outLines(lineCount * 2)
      outLines(lineCount) = Replace(CStr(ms / 1000.0), ",", ".") & "|" & title
      lineCount = lineCount + 1
      searchPos = fe
    Else
      searchPos = p + 4
    End If
  Else
    searchPos = p + 4
  End If
Loop

If lineCount > 0 Then
  ReDim Preserve outLines(lineCount - 1)
  WriteUtf8 outPath, Join(outLines, vbCrLf)
Else
  WriteUtf8 outPath, "NONE"
End If

Function ReadSize(buf, off, verMajor)
  Dim b0: b0 = AscB(MidB(buf, off, 1))
  Dim b1: b1 = AscB(MidB(buf, off + 1, 1))
  Dim b2: b2 = AscB(MidB(buf, off + 2, 1))
  Dim b3: b3 = AscB(MidB(buf, off + 3, 1))
  If verMajor = 4 And b0 < 128 And b1 < 128 And b2 < 128 And b3 < 128 Then
    ReadSize = (b0 * 2097152) + (b1 * 16384) + (b2 * 128) + b3
  Else
    ReadSize = (b0 * 16777216) + (b1 * 65536) + (b2 * 256) + b3
  End If
End Function

Function DecodeTextFast(buf, startPos, byteLen)
  If byteLen <= 1 Then DecodeTextFast = "": Exit Function
  Dim enc: enc = AscB(MidB(buf, startPos, 1))
  Dim pos: pos = startPos + 1
  Dim endPos: endPos = startPos + byteLen - 1
  Dim chars()
  ReDim chars(byteLen)
  Dim cnt: cnt = 0
  Dim i

  If enc = 1 Or enc = 2 Then
    Dim littleEndian: littleEndian = (enc <> 2)
    If pos + 1 <= endPos Then
      Dim m0: m0 = AscB(MidB(buf, pos, 1))
      Dim m1: m1 = AscB(MidB(buf, pos + 1, 1))
      If m0 = 255 And m1 = 254 Then
        littleEndian = True: pos = pos + 2
      ElseIf m0 = 254 And m1 = 255 Then
        littleEndian = False: pos = pos + 2
      End If
    End If
    For i = pos To endPos - 1 Step 2
      Dim c0: c0 = AscB(MidB(buf, i, 1))
      Dim c1: c1 = AscB(MidB(buf, i + 1, 1))
      Dim code16
      If littleEndian Then code16 = c0 + (c1 * 256) Else code16 = (c0 * 256) + c1
      If code16 = 0 Then Exit For
      chars(cnt) = ChrW(code16)
      cnt = cnt + 1
    Next
    If cnt > 0 Then ReDim Preserve chars(cnt - 1): DecodeTextFast = Trim(Join(chars, "")) Else DecodeTextFast = ""
    Exit Function
  End If

  If enc = 3 Then
    i = pos
    Do While i <= endPos
      Dim b1: b1 = AscB(MidB(buf, i, 1))
      If b1 = 0 Then Exit Do
      If b1 < 128 Then
        chars(cnt) = ChrW(b1): cnt = cnt + 1: i = i + 1
      ElseIf (b1 And 224) = 192 And i + 1 <= endPos Then
        Dim b2: b2 = AscB(MidB(buf, i + 1, 1))
        chars(cnt) = ChrW(((b1 And 31) * 64) + (b2 And 63)): cnt = cnt + 1: i = i + 2
      ElseIf (b1 And 240) = 224 And i + 2 <= endPos Then
        Dim u2: u2 = AscB(MidB(buf, i + 1, 1))
        Dim u3: u3 = AscB(MidB(buf, i + 2, 1))
        chars(cnt) = ChrW(((b1 And 15) * 4096) + ((u2 And 63) * 64) + (u3 And 63)): cnt = cnt + 1: i = i + 3
      Else
        i = i + 1
      End If
    Loop
    If cnt > 0 Then ReDim Preserve chars(cnt - 1): DecodeTextFast = Trim(Join(chars, "")) Else DecodeTextFast = ""
    Exit Function
  End If

  For i = pos To endPos
    Dim bc: bc = AscB(MidB(buf, i, 1))
    If bc = 0 Then Exit For
    chars(cnt) = Chr(bc): cnt = cnt + 1
  Next
  If cnt > 0 Then ReDim Preserve chars(cnt - 1): DecodeTextFast = Trim(Join(chars, "")) Else DecodeTextFast = ""
End Function

Sub WriteUtf8(path, txt)
  Dim tmp: tmp = path & ".part"
  Dim st: Set st = CreateObject("ADODB.Stream")
  st.Type = 2: st.Charset = "utf-8": st.Open: st.WriteText txt
  st.SaveToFile tmp, 2: st.Close
  If fso.FileExists(path) Then fso.DeleteFile path, True
  fso.MoveFile tmp, path
End Sub
