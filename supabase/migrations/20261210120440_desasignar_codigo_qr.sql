create or replace function public.desasignar_codigo_qr(_vehiculo_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public
as $function$
declare
  _taller uuid := public.mi_taller_id();
  _token text;
begin
  if _taller is null then
    raise exception 'No hay un taller activo';
  end if;

  select qr_token into _token
  from public.vehiculos
  where id = _vehiculo_id and taller_id = _taller
  for update;

  if not found then
    raise exception 'Vehículo no encontrado';
  end if;

  update public.codigos_qr
  set estado = 'desactivado', vehiculo_id = null
  where taller_id = _taller
    and estado = 'asignado'
    and (vehiculo_id = _vehiculo_id or codigo = _token);

  update public.vehiculos
  set qr_token = null
  where id = _vehiculo_id and taller_id = _taller;

  return true;
end;
$function$;

revoke execute on function public.desasignar_codigo_qr(uuid) from public, anon;
grant execute on function public.desasignar_codigo_qr(uuid) to authenticated;
