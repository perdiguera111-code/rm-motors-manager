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
        Update: { id?: string; codigo_dtc?: string; marca?: string | null; modelo?: string | null; anio?: number | null; motor?: string | null; sintomas?: string; pruebas_realizadas?: string | null; solucion?: string | null; estado?: "resuelto" | "no_resuelto" | "pendiente"; taller_origen_id?: string; creado_por?: string; created_at?: string; updated_at?: string }
        Relationships: []
      }
      auditoria_actividad: {
        Row: {
          accion: string
          actor_nombre: string
          actor_user_id: string | null
          campos_modificados: string[]
          datos_anteriores: Json | null
          datos_nuevos: Json | null
          empresa_id: string | null
          id: number
          ocurrido_en: string
          registro_id: string | null
          sucursal_id: string | null
          sucursal_nombre: string
          tabla: string
        }
        Insert: {
          accion: string
          actor_nombre: string
          actor_user_id?: string | null
          campos_modificados?: string[]
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
          empresa_id?: string | null
          id?: number
          ocurrido_en?: string
          registro_id?: string | null
          sucursal_id?: string | null
          sucursal_nombre: string
          tabla: string
        }
        Update: {
          accion?: string
          actor_nombre?: string
          actor_user_id?: string | null
          campos_modificados?: string[]
          datos_anteriores?: Json | null
          datos_nuevos?: Json | null
          empresa_id?: string | null
          id?: number
          ocurrido_en?: string
          registro_id?: string | null
          sucursal_id?: string | null
          sucursal_nombre?: string
          tabla?: string
        }
        Relationships: []
      }
      papelera_registros: {
        Row: {
          datos_originales: Json
          eliminado_en: string
          eliminado_por: string | null
          eliminado_por_nombre: string
          empresa_id: string
          id: string
          registro_id: string
          sucursal_id: string
          sucursal_nombre: string
          tabla: string
        }
        Insert: {
          datos_originales: Json
          eliminado_en?: string
          eliminado_por?: string | null
          eliminado_por_nombre: string
          empresa_id: string
          id?: string
          registro_id: string
          sucursal_id: string
          sucursal_nombre: string
          tabla: string
        }
        Update: {
          datos_originales?: Json
          eliminado_en?: string
          eliminado_por?: string | null
          eliminado_por_nombre?: string
          empresa_id?: string
          id?: string
          registro_id?: string
          sucursal_id?: string
          sucursal_nombre?: string
          tabla?: string
        }
        Relationships: []
      }
      certificados_garantia: {
        Row: {
          aplica: boolean
          condiciones: string
          descripcion_publica: string
          dias: number | null
          emitido_en: string
          emitido_por: string | null
          fecha_inicio: string
          fecha_vencimiento: string | null
          id: string
          preset_nombre: string | null
          taller_id: string
          trabajo_id: string
        }
        ComputedFields: never
        Insert: {
          aplica: boolean
          condiciones: string
          descripcion_publica: string
          dias?: number | null
          emitido_en?: string
          emitido_por?: string | null
          fecha_inicio: string
          fecha_vencimiento?: string | null
          id?: string
          preset_nombre?: string | null
          taller_id: string
          trabajo_id: string
        }
        Update: {
          aplica?: boolean
          condiciones?: string
          descripcion_publica?: string
          dias?: number | null
          emitido_en?: string
          emitido_por?: string | null
          fecha_inicio?: string
          fecha_vencimiento?: string | null
          id?: string
          preset_nombre?: string | null
          taller_id?: string
          trabajo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificados_garantia_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificados_garantia_trabajo_id_fkey"
            columns: ["trabajo_id"]
            isOneToOne: true
            referencedRelation: "trabajos_orden"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          created_at: string
          direccion: string | null
          dni_cuit: string | null
          email: string | null
          id: string
          nombre: string
          notas: string | null
          taller_id: string
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direccion?: string | null
          dni_cuit?: string | null
          email?: string | null
          id?: string
          nombre: string
          notas?: string | null
          taller_id?: string
          telefono?: string | null
        }
        Update: {
          created_at?: string
          direccion?: string | null
          dni_cuit?: string | null
          email?: string | null
          id?: string
          nombre?: string
          notas?: string | null
          taller_id?: string
          telefono?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clientes_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      codigos_qr: {
        Row: {
          asignado_en: string | null
          codigo: string
          creado_por: string | null
          created_at: string
          estado: string
          etiqueta: string | null
          id: string
          taller_id: string
          vehiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          asignado_en?: string | null
          codigo: string
          creado_por?: string | null
          created_at?: string
          estado?: string
          etiqueta?: string | null
          id?: string
          taller_id?: string
          vehiculo_id?: string | null
        }
        Update: {
          asignado_en?: string | null
          codigo?: string
          creado_por?: string | null
          created_at?: string
          estado?: string
          etiqueta?: string | null
          id?: string
          taller_id?: string
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "codigos_qr_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codigos_qr_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      evidencias_reparacion: {
        Row: {
          certificado_id: string | null
          fase: string
          id: string
          leyenda: string
          public_storage_path: string | null
          storage_path: string
          subido_en: string
          subido_por: string | null
          taller_id: string
          trabajo_id: string
          visible_cliente: boolean
        }
        ComputedFields: never
        Insert: {
          certificado_id?: string | null
          fase: string
          id?: string
          leyenda: string
          public_storage_path?: string | null
          storage_path: string
          subido_en?: string
          subido_por?: string | null
          taller_id: string
          trabajo_id: string
          visible_cliente?: boolean
        }
        Update: {
          certificado_id?: string | null
          fase?: string
          id?: string
          leyenda?: string
          public_storage_path?: string | null
          storage_path?: string
          subido_en?: string
          subido_por?: string | null
          taller_id?: string
          trabajo_id?: string
          visible_cliente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "evidencias_reparacion_certificado_id_fkey"
            columns: ["certificado_id"]
            isOneToOne: false
            referencedRelation: "certificados_garantia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidencias_reparacion_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidencias_reparacion_trabajo_id_fkey"
            columns: ["trabajo_id"]
            isOneToOne: false
            referencedRelation: "trabajos_orden"
            referencedColumns: ["id"]
          },
        ]
      }
      garantias_presets: {
        Row: {
          activo: boolean; predeterminado: boolean
          condiciones: string
          created_at: string
          dias: number
          id: string
          nombre: string
          taller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean; predeterminado?: boolean
          condiciones: string
          created_at?: string
          dias: number
          id?: string
          nombre: string
          taller_id?: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          predeterminado?: boolean
          condiciones?: string
          created_at?: string
          dias?: number
          id?: string
          nombre?: string
          taller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "garantias_presets_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_estados_orden: {
        Row: {
          actor_id: string | null
          estado_anterior: string | null
          estado_nuevo: string
          id: string
          ocurrido_en: string
          orden_id: string
          taller_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          estado_anterior?: string | null
          estado_nuevo: string
          id?: string
          ocurrido_en?: string
          orden_id: string
          taller_id: string
        }
        Update: {
          actor_id?: string | null
          estado_anterior?: string | null
          estado_nuevo?: string
          id?: string
          ocurrido_en?: string
          orden_id?: string
          taller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historial_estados_orden_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_trabajo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_estados_orden_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_estados_trabajo: {
        Row: {
          actor_id: string | null
          estado_anterior: string | null
          estado_nuevo: string
          id: string
          ocurrido_en: string
          taller_id: string
          trabajo_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          estado_anterior?: string | null
          estado_nuevo: string
          id?: string
          ocurrido_en?: string
          taller_id: string
          trabajo_id: string
        }
        Update: {
          actor_id?: string | null
          estado_anterior?: string | null
          estado_nuevo?: string
          id?: string
          ocurrido_en?: string
          taller_id?: string
          trabajo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historial_estados_trabajo_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_estados_trabajo_trabajo_id_fkey"
            columns: ["trabajo_id"]
            isOneToOne: false
            referencedRelation: "trabajos_orden"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_reclamos_garantia: {
        Row: {
          actor_id: string | null
          decision: string | null
          estado_anterior: string | null
          estado_nuevo: string
          id: string
          ocurrido_en: string
          reclamo_id: string
          taller_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          decision?: string | null
          estado_anterior?: string | null
          estado_nuevo: string
          id?: string
          ocurrido_en?: string
          reclamo_id: string
          taller_id: string
        }
        Update: {
          actor_id?: string | null
          decision?: string | null
          estado_anterior?: string | null
          estado_nuevo?: string
          id?: string
          ocurrido_en?: string
          reclamo_id?: string
          taller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historial_reclamos_garantia_reclamo_id_fkey"
            columns: ["reclamo_id"]
            isOneToOne: false
            referencedRelation: "reclamos_garantia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_reclamos_garantia_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosticos: {
        Row: {
          codigos_dtc: Json
          created_at: string
          creado_por: string | null
          datos_registrados: Json
          diagnostico: string | null
          estado: string
          id: string
          kilometraje: number | null
          orden_id: string | null
          pruebas_realizadas: string | null
          recomendacion: string | null
          sistema: string
          sintomas: string
          taller_id: string
          updated_at: string
          vehiculo_id: string
        }
        Insert: {
          codigos_dtc?: Json
          created_at?: string
          creado_por?: string | null
          datos_registrados?: Json
          diagnostico?: string | null
          estado?: string
          id?: string
          kilometraje?: number | null
          orden_id?: string | null
          pruebas_realizadas?: string | null
          recomendacion?: string | null
          sistema?: string
          sintomas: string
          taller_id?: string
          updated_at?: string
          vehiculo_id: string
        }
        Update: {
          codigos_dtc?: Json
          created_at?: string
          creado_por?: string | null
          datos_registrados?: Json
          diagnostico?: string | null
          estado?: string
          id?: string
          kilometraje?: number | null
          orden_id?: string | null
          pruebas_realizadas?: string | null
          recomendacion?: string | null
          sistema?: string
          sintomas?: string
          taller_id?: string
          updated_at?: string
          vehiculo_id?: string
        }
        Relationships: []
      }
      movimientos_caja: {
        Row: {
          anulado_en: string | null
          anulado_motivo: string | null
          anulado_por: string | null
          concepto: string
          created_at: string
          fecha: string
          id: string
          medio_pago: string | null
          monto: number
          orden_id: string | null
          sesion_id: string | null
          taller_id: string
          tipo: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          anulado_en?: string | null
          anulado_motivo?: string | null
          anulado_por?: string | null
          concepto: string
          created_at?: string
          fecha?: string
          id?: string
          medio_pago?: string | null
          monto: number
          orden_id?: string | null
          sesion_id?: string | null
          taller_id?: string
          tipo: string
          usuario_id?: string | null
        }
        Update: {
          anulado_en?: string | null
          anulado_motivo?: string | null
          anulado_por?: string | null
          concepto?: string
          created_at?: string
          fecha?: string
          id?: string
          medio_pago?: string | null
          monto?: number
          orden_id?: string | null
          sesion_id?: string | null
          taller_id?: string
          tipo?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_caja_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_trabajo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_caja_sesion_id_fkey"
            columns: ["sesion_id"]
            isOneToOne: false
            referencedRelation: "caja_sesiones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_caja_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      caja_sesiones: {
        Row: {
          abierta_en: string
          abierta_por: string | null
          cerrada_en: string | null
          cerrada_por: string | null
          diferencia: number | null
          efectivo_contado: number | null
          estado: string
          id: string
          observaciones_apertura: string | null
          observaciones_cierre: string | null
          saldo_inicial: number
          saldo_teorico_cierre: number | null
          taller_id: string
        }
        Insert: {
          abierta_en?: string
          abierta_por?: string | null
          cerrada_en?: string | null
          cerrada_por?: string | null
          diferencia?: number | null
          efectivo_contado?: number | null
          estado?: string
          id?: string
          observaciones_apertura?: string | null
          observaciones_cierre?: string | null
          saldo_inicial?: number
          saldo_teorico_cierre?: number | null
          taller_id?: string
        }
        Update: {
          abierta_en?: string
          abierta_por?: string | null
          cerrada_en?: string | null
          cerrada_por?: string | null
          diferencia?: number | null
          efectivo_contado?: number | null
          estado?: string
          id?: string
          observaciones_apertura?: string | null
          observaciones_cierre?: string | null
          saldo_inicial?: number
          saldo_teorico_cierre?: number | null
          taller_id?: string
        }
        Relationships: []
      }
      orden_items: {
        Row: {
          cantidad: number
          completado: boolean
          costo_unitario: number
          created_at: string
          descripcion: string
          id: string
          orden_id: string
          posicion: number
          precio_unitario: number
          producto_id: string | null
          taller_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          completado?: boolean
          costo_unitario?: number
          created_at?: string
          descripcion: string
          id?: string
          orden_id: string
          posicion?: number
          precio_unitario?: number
          producto_id?: string | null
          taller_id?: string
          tipo?: string
        }
        Update: {
          cantidad?: number
          completado?: boolean
          costo_unitario?: number
          created_at?: string
          descripcion?: string
          id?: string
          orden_id?: string
          posicion?: number
          precio_unitario?: number
          producto_id?: string | null
          taller_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "orden_items_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_trabajo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orden_items_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "stock_productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orden_items_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      ordenes_trabajo: {
        Row: {
          cliente_id: string | null
          created_at: string
          descripcion: string | null
          estado: string
          estado_actualizado_en: string
          fecha_entrega: string | null
          fecha_estimada_entrega: string | null
          fecha_ingreso: string
          id: string
          km_ingreso: number | null
          mecanico_id: string | null
          empleado_taller_id: string | null
          numero: number
          taller_id: string
          total: number
          vehiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          created_at?: string
          descripcion?: string | null
          estado?: string
          estado_actualizado_en?: string
          fecha_entrega?: string | null
          fecha_estimada_entrega?: string | null
          fecha_ingreso?: string
          id?: string
          km_ingreso?: number | null
          mecanico_id?: string | null
          empleado_taller_id?: string | null
          numero?: number
          taller_id?: string
          total?: number
          vehiculo_id?: string | null
        }
        Update: {
          cliente_id?: string | null
          created_at?: string
          descripcion?: string | null
          estado?: string
          estado_actualizado_en?: string
          fecha_entrega?: string | null
          fecha_estimada_entrega?: string | null
          fecha_ingreso?: string
          id?: string
          km_ingreso?: number | null
          mecanico_id?: string | null
          empleado_taller_id?: string | null
          numero?: number
          taller_id?: string
          total?: number
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ordenes_trabajo_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordenes_trabajo_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordenes_trabajo_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles_usuarios: {
        Row: {
          created_at: string
          nombre: string | null
          taller_activo_id: string
          taller_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          nombre?: string | null
          taller_activo_id?: string
          taller_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          nombre?: string | null
          taller_activo_id?: string
          taller_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfiles_usuarios_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      presupuesto_items: {
        Row: {
          cantidad: number
          completado: boolean
          costo_unitario: number
          created_at: string
          descripcion: string
          id: string
          posicion: number
          precio_unitario: number
          presupuesto_id: string
          taller_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          completado?: boolean
          costo_unitario?: number
          created_at?: string
          descripcion: string
          id?: string
          posicion?: number
          precio_unitario?: number
          presupuesto_id: string
          taller_id: string
          tipo: string
        }
        Update: {
          cantidad?: number
          completado?: boolean
          costo_unitario?: number
          created_at?: string
          descripcion?: string
          id?: string
          posicion?: number
          precio_unitario?: number
          presupuesto_id?: string
          taller_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "presupuesto_items_presupuesto_id_fkey"
            columns: ["presupuesto_id"]
            isOneToOne: false
            referencedRelation: "presupuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuesto_items_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      presupuestos: {
        Row: {
          anio: number | null
          bonificacion_automatica: number
          cliente_id: string | null
          cliente_nombre: string | null
          cliente_telefono: string | null
          convertido_en: string | null
          creado_por: string | null
          created_at: string
          descuento_manual: number
          descuento_manual_activo: boolean
          descuento_manual_porcentaje: number
          estado: string
          fecha_vencimiento: string | null
          id: string
          iva_activo: boolean
          iva_importe: number
          iva_porcentaje: number
          iva_sobre: string
          marca: string | null
          modelo: string | null
          numero: number
          observaciones: string | null
          orden_id: string | null
          patente: string | null
          subtotal: number
          taller_id: string
          total: number
          updated_at: string
          vehiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          anio?: number | null
          bonificacion_automatica?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          convertido_en?: string | null
          creado_por?: string | null
          created_at?: string
          descuento_manual?: number
          descuento_manual_activo?: boolean
          descuento_manual_porcentaje?: number
          estado?: string
          fecha_vencimiento?: string | null
          id?: string
          iva_activo?: boolean
          iva_importe?: number
          iva_porcentaje?: number
          iva_sobre?: string
          marca?: string | null
          modelo?: string | null
          numero?: number
          observaciones?: string | null
          orden_id?: string | null
          patente?: string | null
          subtotal?: number
          taller_id?: string
          total?: number
          updated_at?: string
          vehiculo_id?: string | null
        }
        Update: {
          anio?: number | null
          bonificacion_automatica?: number
          cliente_id?: string | null
          cliente_nombre?: string | null
          cliente_telefono?: string | null
          convertido_en?: string | null
          creado_por?: string | null
          created_at?: string
          descuento_manual?: number
          descuento_manual_activo?: boolean
          descuento_manual_porcentaje?: number
          estado?: string
          fecha_vencimiento?: string | null
          id?: string
          iva_activo?: boolean
          iva_importe?: number
          iva_porcentaje?: number
          iva_sobre?: string
          marca?: string | null
          modelo?: string | null
          numero?: number
          observaciones?: string | null
          orden_id?: string | null
          patente?: string | null
          subtotal?: number
          taller_id?: string
          total?: number
          updated_at?: string
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "presupuestos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuestos_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_trabajo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuestos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presupuestos_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      reclamos_garantia: {
        Row: {
          certificado_id: string
          created_at: string
          decision: string | null
          descripcion_cliente: string
          estado: string
          id: string
          revisado_en: string | null
          revisado_por: string | null
          taller_id: string
        }
        ComputedFields: never
        Insert: {
          certificado_id: string
          created_at?: string
          decision?: string | null
          descripcion_cliente: string
          estado?: string
          id?: string
          revisado_en?: string | null
          revisado_por?: string | null
          taller_id: string
        }
        Update: {
          certificado_id?: string
          created_at?: string
          decision?: string | null
          descripcion_cliente?: string
          estado?: string
          id?: string
          revisado_en?: string | null
          revisado_por?: string | null
          taller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reclamos_garantia_certificado_id_fkey"
            columns: ["certificado_id"]
            isOneToOne: false
            referencedRelation: "certificados_garantia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reclamos_garantia_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      recordatorios: {
        Row: {
          cliente_id: string | null
          completado_en: string | null
          created_at: string
          creado_por: string | null
          descripcion: string | null
          estado: string
          id: string
          orden_id: string | null
          programado_para: string
          tipo: string
          titulo: string
          taller_id: string
          updated_at: string
          vehiculo_id: string | null
        }
        Insert: {
          cliente_id?: string | null
          completado_en?: string | null
          created_at?: string
          creado_por?: string | null
          descripcion?: string | null
          estado?: string
          id?: string
          orden_id?: string | null
          programado_para: string
          tipo?: string
          titulo: string
          taller_id?: string
          updated_at?: string
          vehiculo_id?: string | null
        }
        Update: {
          cliente_id?: string | null
          completado_en?: string | null
          created_at?: string
          creado_por?: string | null
          descripcion?: string | null
          estado?: string
          id?: string
          orden_id?: string | null
          programado_para?: string
          tipo?: string
          titulo?: string
          taller_id?: string
          updated_at?: string
          vehiculo_id?: string | null
        }
        Relationships: []
      }
      avisos_stock_fluidos: {
        Row: { id: string; taller_id: string; usuario_id: string; movimiento_id: string; titulo: string; mensaje: string; leido_en: string | null; created_at: string }
        Insert: { id?: string; taller_id: string; usuario_id: string; movimiento_id: string; titulo: string; mensaje: string; leido_en?: string | null; created_at?: string }
        Update: { id?: string; taller_id?: string; usuario_id?: string; movimiento_id?: string; titulo?: string; mensaje?: string; leido_en?: string | null; created_at?: string }
        Relationships: []
      }
      stock_envases: {
        Row: { id: string; taller_id: string; producto_id: string; tipo_envase: string; capacidad_litros: number; litros_restantes: number; marca: string | null; color: string | null; identificador: string | null; activo: boolean; created_at: string; updated_at: string }
        Insert: { id?: string; taller_id: string; producto_id: string; tipo_envase: string; capacidad_litros: number; litros_restantes: number; marca?: string | null; color?: string | null; identificador?: string | null; activo?: boolean; created_at?: string; updated_at?: string }
        Update: { id?: string; taller_id?: string; producto_id?: string; tipo_envase?: string; capacidad_litros?: number; litros_restantes?: number; marca?: string | null; color?: string | null; identificador?: string | null; activo?: boolean; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "stock_envases_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "stock_productos"; referencedColumns: ["id"] },
          { foreignKeyName: "stock_envases_taller_id_fkey"; columns: ["taller_id"]; isOneToOne: false; referencedRelation: "talleres"; referencedColumns: ["id"] },
        ]
      }
      stock_movimientos: {
        Row: {
          cantidad: number
          cantidad_anterior: number
          cantidad_resultante: number
          created_at: string
          empleado_nombre: string | null
          empleado_user_id: string | null
          empleado_taller_id: string | null
          envase_id: string | null
          id: string
          motivo: string
          orden_id: string | null
          patente: string | null
          qr_acceso_id: string | null
          producto_id: string
          taller_id: string
          tipo: string
          usuario_id: string | null
        }
        Insert: {
          cantidad: number
          cantidad_anterior?: number
          cantidad_resultante?: number
          created_at?: string
          empleado_nombre?: string | null
          empleado_user_id?: string | null
          empleado_taller_id?: string | null
          envase_id?: string | null
          id?: string
          motivo: string
          orden_id?: string | null
          patente?: string | null
          qr_acceso_id?: string | null
          producto_id: string
          taller_id?: string
          tipo: string
          usuario_id?: string | null
        }
        Update: never
        Relationships: []
      }
      stock_productos: {
        Row: {
          cantidad: number
          codigo: string | null
          created_at: string
          id: string
          nombre: string
          precio_costo: number
          precio_venta: number
          stock_minimo: number
          taller_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number
          codigo?: string | null
          created_at?: string
          id?: string
          nombre: string
          precio_costo?: number
          precio_venta?: number
          stock_minimo?: number
          taller_id?: string
        }
        Update: {
          cantidad?: number
          codigo?: string | null
          created_at?: string
          id?: string
          nombre?: string
          precio_costo?: number
          precio_venta?: number
          stock_minimo?: number
          taller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_productos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      talleres: {
        Row: {
          creado_por: string
          created_at: string
          direccion: string | null
          id: string
          logo_url: string | null
          nombre: string
          telefono: string | null
          activa: boolean
          archivado_en: string | null
        }
        ComputedFields: never
        Insert: {
          creado_por: string
          created_at?: string
          direccion?: string | null
          id?: string
          logo_url?: string | null
          nombre: string
          telefono?: string | null
          activa?: boolean
          archivado_en?: string | null
        }
        Update: {
          creado_por?: string
          created_at?: string
          direccion?: string | null
          id?: string
          logo_url?: string | null
          nombre?: string
          telefono?: string | null
          activa?: boolean
          archivado_en?: string | null
        }
        Relationships: []
      }
      trabajos_orden: {
        Row: {
          creado_por: string | null
          created_at: string
          descripcion: string
          descripcion_publica: string
          estado: string
          id: string
          mecanico_id: string | null
          notas_internas: string | null
          orden_id: string
          posicion: number
          taller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          creado_por?: string | null
          created_at?: string
          descripcion: string
          descripcion_publica: string
          estado?: string
          id?: string
          mecanico_id?: string | null
          notas_internas?: string | null
          orden_id: string
          posicion?: number
          taller_id?: string
          updated_at?: string
        }
        Update: {
          creado_por?: string | null
          created_at?: string
          descripcion?: string
          descripcion_publica?: string
          estado?: string
          id?: string
          mecanico_id?: string | null
          notas_internas?: string | null
          orden_id?: string
          posicion?: number
          taller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trabajos_orden_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_trabajo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trabajos_orden_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      turnos: {
        Row: {
          cliente_id: string | null
          cliente_nuevo_nombre: string | null
          cliente_nuevo_telefono: string | null
          created_at: string
          estado: string
          fecha_hora: string
          id: string
          motivo: string | null
          taller_id: string
          vehiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          cliente_nuevo_nombre?: string | null
          cliente_nuevo_telefono?: string | null
          created_at?: string
          estado?: string
          fecha_hora: string
          id?: string
          motivo?: string | null
          taller_id?: string
          vehiculo_id?: string | null
        }
        Update: {
          cliente_id?: string | null
          cliente_nuevo_nombre?: string | null
          cliente_nuevo_telefono?: string | null
          created_at?: string
          estado?: string
          fecha_hora?: string
          id?: string
          motivo?: string | null
          taller_id?: string
          vehiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turnos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turnos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turnos_vehiculo_id_fkey"
            columns: ["vehiculo_id"]
            isOneToOne: false
            referencedRelation: "vehiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["rol_taller"]
          taller_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["rol_taller"]
          taller_id: string
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["rol_taller"]
          taller_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
      vehiculos: {
        Row: {
          anio: number | null
          cliente_id: string | null
          foto_path: string | null
          motor: string | null
          tipo: string | null
          uso: string | null
          color: string | null
          created_at: string
          id: string
          km: number | null
          marca: string | null
          modelo: string | null
          patente: string
          qr_token: string
          taller_id: string
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          anio?: number | null
          cliente_id?: string | null
          foto_path?: string | null
          motor?: string | null
          tipo?: string | null
          uso?: string | null
          color?: string | null
          created_at?: string
          id?: string
          km?: number | null
          marca?: string | null
          modelo?: string | null
          patente: string
          qr_token?: string
          taller_id?: string
          vin?: string | null
        }
        Update: {
          anio?: number | null
          cliente_id?: string | null
          foto_path?: string | null
          motor?: string | null
          tipo?: string | null
          uso?: string | null
          color?: string | null
          created_at?: string
          id?: string
          km?: number | null
          marca?: string | null
          modelo?: string | null
          patente?: string
          qr_token?: string
          taller_id?: string
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehiculos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehiculos_taller_id_fkey"
            columns: ["taller_id"]
            isOneToOne: false
            referencedRelation: "talleres"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      crear_envase_stock: {
        Args: { p_producto_id: string; p_tipo_envase: string; p_capacidad_litros: number; p_litros_iniciales: number; p_marca?: string | null; p_color?: string | null; p_identificador?: string | null }
        Returns: string
      }
      crear_qr_stock_publico: { Args: Record<PropertyKey, never>; Returns: string }
      estado_qr_stock_publico: { Args: Record<PropertyKey, never>; Returns: boolean }
      revocar_qr_stock_publico: { Args: Record<PropertyKey, never>; Returns: boolean }
      obtener_datos_qr_stock: { Args: { p_token: string }; Returns: Json }
      registrar_despacho_stock_publico: { Args: { p_token: string; p_envase_id: string; p_litros: number; p_patente: string; p_empleado_id: string }; Returns: Json }
      cerrar_sesion_caja: {
        Args: { _efectivo_contado: number; _observaciones?: string | null; _sesion_id: string }
        Returns: Database["public"]["Tables"]["caja_sesiones"]["Row"]
      }
      asignar_codigo_qr: {
        Args: { _codigo_id: string; _vehiculo_id: string }
        Returns: boolean
      }
      convertir_presupuesto_a_orden: {
        Args: { _presupuesto_id: string }
        Returns: string
      }
      aprobar_y_convertir_presupuesto: {
        Args: { _presupuesto_id: string }
        Returns: string
      }
      crear_taller: {
        Args: {
          _direccion: string
          _logo_url: string
          _nombre: string
          _telefono: string
        }
        Returns: string
      }
      guardar_items_orden: {
        Args: { _items: Json; _orden_id: string }
        Returns: number
      }
      guardar_presupuesto: {
        Args: { _datos: Json; _items: Json; _presupuesto_id: string }
        Returns: string
      }
      restaurar_papelera_registro: { Args: { _papelera_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["rol_taller"]
          _taller_id: string
          _user_id: string
        }
        Returns: boolean
      }
      historial_publico: { Args: { _token: string }; Returns: Json }
      mi_taller_id: { Args: Record<PropertyKey, never>; Returns: string }
      mis_sucursales: {
        Args: Record<PropertyKey, never>
        Returns: { taller_id: string; nombre: string; direccion: string | null; telefono: string | null; rol: string; es_activa: boolean }[]
      }
      seleccionar_sucursal: { Args: { _taller_id: string }; Returns: string }
      listar_sucursales_empresa: { Args: Record<PropertyKey, never>; Returns: { taller_id: string; nombre: string; direccion: string | null; telefono: string | null; activa: boolean; archivado_en: string | null; es_actual: boolean }[] }
      desactivar_sucursal: { Args: { _taller_id: string }; Returns: boolean }
      archivar_sucursal: { Args: { _taller_id: string }; Returns: boolean }
      reactivar_sucursal: { Args: { _taller_id: string }; Returns: boolean }
      eliminar_sucursal_definitivamente: { Args: { _taller_id: string }; Returns: boolean }
      eliminar_revision_mecanico: { Args: { _revision_id: string }; Returns: boolean }
      establecer_preset_garantia_predeterminado: { Args: { _preset_id: string }; Returns: boolean }
      finalizar_entrega_orden: { Args: { _orden_id: string }; Returns: number }
      crear_sucursal: { Args: { _nombre: string; _direccion?: string | null; _telefono?: string | null }; Returns: string }
      solicitar_revision_garantia: {
        Args: { _certificado_id: string; _descripcion: string; _token: string }
        Returns: string
      }
    }
    Enums: {
      rol_taller: "dueno" | "mecanico"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      rol_taller: ["dueno", "mecanico"],
    },
  },
} as const
