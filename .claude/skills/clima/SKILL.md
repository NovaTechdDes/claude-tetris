---
name: clima
description: Consulta el clima actual y el pronóstico de los próximos días de la ubicación local del usuario (o de una ciudad que indique). Usar cuando pregunte por el clima, la temperatura, si va a llover, el pronóstico o "cómo está el tiempo".
argument-hint: "[ciudad opcional]"
allowed-tools: Bash(curl *)
---

# Clima local

Obtiene el clima con [wttr.in](https://wttr.in), un servicio gratuito que no requiere API key.

## Pasos

1. **Ubicación.**
   - Si el usuario pasó una ciudad (`$ARGUMENTS`), usala. Reemplazá los espacios por `+` (ej. `Buenos+Aires`).
   - Si no pasó ninguna, dejá la ubicación vacía: wttr.in la detecta por la IP.

2. **Consulta.** Pedí el JSON con `curl` (con timeout, por si el servicio no responde):

   ```bash
   curl -s --max-time 10 "https://wttr.in/<ciudad>?format=j1&lang=es"
   ```

   Con ubicación automática la URL queda `https://wttr.in/?format=j1&lang=es`.

3. **Extraé del JSON** estos campos:
   - `nearest_area[0].areaName[0].value` y `country[0].value`: lugar detectado.
   - `current_condition[0]`: `temp_C`, `FeelsLikeC`, `humidity`, `windspeedKmph`, `winddir16Point`, `precipMM` y `lang_es[0].value` (descripción; si no está, `weatherDesc[0].value`).
   - `weather[0..2]`: `date`, `mintempC`, `maxtempC` y, en `hourly`, la mayor `chanceofrain` del día.

4. **Respondé en español**, breve y en este formato:

   ```
   📍 <Ciudad, País>
   Ahora: <descripción>, <temp>°C (sensación <feels>°C)
   Humedad <h>% · Viento <v> km/h <dir> · Lluvia <mm> mm

   Próximos días:
   - <fecha>: mín <x>°C / máx <y>°C · lluvia hasta <z>%
   ```

## Reglas

- Si el usuario preguntó algo puntual ("¿llueve hoy?", "¿llevo abrigo?"), contestá eso primero y después los datos de apoyo.
- Si la ubicación detectada por IP parece incorrecta (VPN, proveedor de internet), avisalo y ofrecé consultar con una ciudad explícita.
- Si `curl` falla o devuelve algo que no es JSON, decí que no se pudo obtener el clima. No inventes datos.
- Unidades métricas (°C, km/h, mm).
