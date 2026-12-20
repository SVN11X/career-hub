Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

repoRoot = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
pythonw = repoRoot & "\backend\.venv\Scripts\pythonw.exe"
launcher = repoRoot & "\scripts\launch_app.py"

If Not fso.FileExists(pythonw) Then
    MsgBox "No se encontro backend\.venv\Scripts\pythonw.exe. Ejecuta 'make install' primero.", vbCritical, "career-hub"
    WScript.Quit 1
End If

shell.Run """" & pythonw & """ """ & launcher & """", 0, False
