export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      catalogo_dtc: {
        Row: { codigo: string; descripcion: string; categoria: string }
        Insert: { codigo: string; descripcion: string; categoria?: string }
        Update: { codigo?: string; descripcion?: string; categoria?: string }
        Relationships: []
      }
      casos_diagnostico_compartidos: {
        Row: { id: string; codigo_dtc: string; marca: string | null; modelo: string | null; anio: number | null; motor: string | null; sintomas: string; pruebas_realizadas: string | null; solucion: string | null; estado: "resuelto" | "no_resuelto" | "pendiente"; taller_origen_id: string; creado_por: string; created_at: string; updated_at: string }
        Insert: { id?: string; codigo_dtc: string; marca?: string | null; modelo?: string | null; anio?: number | null; motor?: string | null; sintomas: string; pruebas_realizadas?: string | null; solucion?: string | null; estado?: "resuelto" | "no_resuelto" | "pendiente"; taller_origen_id: string; creado_por?: string; created_at?: string; updated_at?: string }
        Update: { id?: string; codigo_dtc?: string; marca?: string | null; modelo?: string | ¶»§q«^t(€€€€€€€€€ô°(€€€€€€€t(€€€€€ô(€€€€€±¥•¹Ñ•Ìèì(€€€€€€€I½Üèì(€€€€€€€€€É•…Ñ•‘}…ĞèÍÑÉ¥¹œ(€€€€€€€€€‘¥É•¥½¸èÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€‘¹¥}Õ¥ĞèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€•µ…¥°èÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€¥èÍÑÉ¥¹œ(€€€€€€€€€¹½µ‰É”èÍÑÉ¥¹œ(€€€€€€€€€¹½Ñ…ÌèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€Ñ…±±•É}¥èÍÑÉ¥¹œ(€€€€€€€€€Ñ•±•™½¹¼èÍÑÉ¥¹œğ¹Õ±°(€€€€€€€ô(€€€€€€€½µÁÕÑ•‘¥•±‘Ìè¹•Ù•È(€€€€€€€%¹Í•ÉĞèì(€€€€€€€€€É•…Ñ•‘}…ĞüèÍÑÉ¥¹œ(€€€€€€€€€‘¥É•¥½¸üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€‘¹¥}Õ¥ĞüèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€•µ…¥°üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€¥üèÍÑÉ¥¹œ(€€€€€€€€€¹½µ‰É”èÍÑÉ¥¹œ(€€€€€€€€€¹½Ñ…ÌüèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€Ñ…±±•É}¥üèÍÑÉ¥¹œ(€€€€€€€€€Ñ•±•™½¹¼üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€ô(€€€€€€€UÁ‘…Ñ”èì(€€€€€€€€€É•…Ñ•‘}…ĞüèÍÑÉ¥¹œ(€€€€€€€€€‘¥É•¥½¸üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€‘¹¥}Õ¥ĞüèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€•µ…¥°üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€¥üèÍÑÉ¥¹œ(€€€€€€€€€¹½µ‰É”üèÍÑÉ¥¹œ(€€€€€€€€€¹½Ñ…ÌüèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€Ñ…±±•É}¥üèÍÑÉ¥¹œ(€€€€€€€€€Ñ•±•™½¹¼üèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€ô(€€€€€€€I•±…Ñ¥½¹Í¡¥ÁÌèl(€€€€€€€€€ì(€€€€€€€€€€€™½É•¥¹-•å9…µ”è€‰±¥•¹Ñ•Í}Ñ…±±•É}¥‘}™­•äˆ(€€€€€€€€€€€½±Õµ¹Ìèl‰Ñ…±±•É}¥‰t(€€€€€€€€€€€¥Í=¹•Q½=¹”è™…±Í”(€€€€€€€€€€€É•™•É•¹•‘I•±…Ñ¥½¸è€‰Ñ…±±•É•Ìˆ(€€€€€€€€€€€É•™•É•¹•‘½±Õµ¹Ìèl‰¥‰t(€€€€€€€€€ô°(€€€€€€€t(€€€€€ô(€€€€€½‘¥½Í}ÅÈèì(€€€€€€€I½Üèì(€€€€€€€€€…Í¥¹…‘½}•¸èÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€½‘¥¼èÍÑÉ¥¹œ(€€€€€€€€€É•…‘½}Á½ÈèÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€É•…Ñ•‘}…ĞèÍÑÉ¥¹œ(€€€€€€€€€•ÍÑ…‘¼èÍÑÉ¥¹œ(€€€€€€€€€•Ñ¥ÅÕ•Ñ„èÍÑÉ¥¹œğ¹Õ±°(€€€€€€€€€¥èÍÑÉ¥¹œ(€€€€€€€‚ÚîÆ­yÖSó¢7G&–æp¢Ö&6ó¢7G&–ærÂçVÆÀ¢ÖöFVÆóó¢7G&–ærÂçVÆÀ¢çVÖW&óó¢çVÖ&W ¢ö'6W'f6–öæW3ó¢7G&–ærÂçVÆÀ¢÷&FVåö–Có¢7G&–ærÂçVÆÀ¢FVçFSó¢7G&–ærÂçVÆÀ¢7V'F÷FÃó¢çVÖ&W ¢FÆÆW%ö–Có¢7G&–æp¢F÷FÃó¢çVÖ&W ¢WFFVEöCó¢7G&–æp¢fV†–7VÆõö–Có¢7G&–ærÂçVÆÀ¢Ğ¢&VÆF–öç6†—3¢°¢°¢f÷&V–vä¶W”æÖS¢'&W7WVW7F÷5ö6Æ–VçFUö–Eöf¶W’ ¢6öÇVÖç3¢²&6Æ–VçFUö–B%Ğ¢—4öæUFôöæS¢fÇ6P¢&VfW&Væ6VE&VÆF–öã¢&6Æ–VçFW2 ¢&VfW&Væ6VD6öÇVÖç3¢²&–B%Ğ¢ÒÀ¢°¢f÷&V–vä¶W”æÖS¢'&W7WVW7F÷5ö÷&FVåö–Eöf¶W’ ¢6öÇVÖç3¢²&÷&FVåö–B%Ğ¢—4öæUFôöæS¢fÇ6P¢&VfW&Væ6VE&VÆF–öã¢&÷&FVæW5÷G&&¦ò ¢&VfW&Væ6VD6öÇVÖç3¢²&–B%Ğ¢ÒÀ¢°¢f÷&V–vä¶W”æÖS¢'&W7WVW7F÷5÷FÆÆW%ö–Eöf¶W’ ¢6öÇVÖç3¢²'FÆÆW%ö–B%Ğ¢—4öæUFôöæS¢fÇ6P¢&VfW&Væ6VE&VÆF–öã¢'FÆÆW&W2 ¢&VfW&Væ6VD6öÇVÖç3¢²&–B%Ğ¢ÒÀ¢°¢f÷&V–vä¶W”æÖS¢'&W7WVW7F÷5÷fV†–7VÆõö–Eöf¶W’ ¢6öÇVÖç3¢²'fV†–7VÆõö–B%Ğ¢—4öæUFôöæS¢fÇ6P¢&VfW&Væ6VE&VÆF–öã¢'fV†–7VÆ÷2 ¢&VfW&Væ6VD6öÇVÖç3¢²&–B%Ğ¢ÒÀ¢Ğ¢Ğ¢&V6ÆÖ÷5öv&çF–¢°¢&÷s¢°¢6W'F–f–6Fõö–C¢7G&–æp¢7&VFVEöC¢7G&–æp¢FV6—6–öã¢7G&–ærÂçVÆÀ¢FW67&—6–ûkºwµç