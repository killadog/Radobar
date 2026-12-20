On Error Resume Next
If WScript.Arguments.Count < 2 Then WScript.Quit
Dim ps1Path: ps1Path = WScript.Arguments(0)
Dim cmdPath: cmdPath = WScript.Arguments(1)
Dim wsh: Set wsh = CreateObject("WScript.Shell")
Dim fullCmd: fullCmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & ps1Path & """ -CmdFile """ & cmdPath & """"
wsh.Run fullCmd, 0, False
