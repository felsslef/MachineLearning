# Palmer Penguins | Explorador

## Como preparar e usar

1. **Instale as dependências**
   Abra o terminal PowerShell no terminal do projeto e execute:
   ```powershell
   python -m pip install -r requirements.txt
   ```

2. **Abra o aplicativo**
   ```powershell
   pythonw servidor.py
   ```

### Gerar o executável (.exe) *(opcional)*

Se quiser gerar o `PalmerPenguins.exe` na pasta `dist`:

```powershell
python -m PyInstaller --onefile --windowed --name "PalmerPenguins" --add-data "index.html;." --add-data "app.js;." --add-data "styles.css;." servidor.py
Copy-Item .\penguins_lter.csv .\dist\penguins_lter.csv
```