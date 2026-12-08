-- =========================================================================
-- AseGurala - Datos de prueba (equivalente al DatabaseSeeder de Laravel)
-- Ejecutar DESPUÉS de la migración. Es idempotente.
-- Los usuarios del panel admin se crean con: npm run crear-admin -- <email> <password>
-- =========================================================================

insert into public.docentes (dni, nombres, apellidos, email) values
  ('12345678', 'FREDDY',         'HUAPAYA CONDORY',   null), -- DNI de prueba: reemplazar por el real
  ('87654321', 'MARIA ELENA',    'TORRES VILLANUEVA', 'mtorres@udh.edu.pe'),
  ('44556677', 'JORGE LUIS',     'PAREDES HUAMAN',    'jparedes@udh.edu.pe')
on conflict (dni) do nothing;

insert into public.cursos (codigo, nombre) values
  ('ING-SIS-01', 'INTERNET DE LAS COSAS (IoT)'),
  ('ING-SIS-02', 'ARQUITECTURA DE COMPUTADORAS Y ARDUINO'),
  ('ING-SIS-03', 'INGENIERÍA DE SOFTWARE II')
on conflict (codigo) do nothing;

-- Asignación docente-curso y horarios (todos los días de la semana)
with asig(dni, codigo, seccion, inicio, fin) as (values
  ('12345678', 'ING-SIS-01', 'A', time '08:00', time '09:30'),
  ('87654321', 'ING-SIS-02', 'A', time '00:00', time '23:59'),
  ('44556677', 'ING-SIS-03', 'B', time '00:00', time '23:59')
), dc as (
  insert into public.docente_curso (docente_id, curso_id)
  select d.id, c.id from asig
    join public.docentes d on d.dni = asig.dni
    join public.cursos c   on c.codigo = asig.codigo
  on conflict (docente_id, curso_id) do update set estado = true
  returning id, docente_id, curso_id
)
insert into public.horarios (docente_curso_id, seccion, dia_semana, hora_inicio, hora_fin)
select dc.id, asig.seccion, dia, asig.inicio, asig.fin
  from dc
  join public.docentes d on d.id = dc.docente_id
  join public.cursos c   on c.id = dc.curso_id
  join asig on asig.dni = d.dni and asig.codigo = c.codigo
  cross join generate_series(1, 7) as dia
 where not exists (
   select 1 from public.horarios h
    where h.docente_curso_id = dc.id and h.dia_semana = dia and h.seccion = asig.seccion);

-- Alumnos ("codigo" = ID de usuario en el ZKTeco) y matrícula por curso
with datos(dni, codigo, apellidos, nombres, curso) as (values
  ('70000001', '1', 'ALVA BERROSPI', 'ANGELA XIMENA', 'ING-SIS-01'),
  ('70000002', '2', 'ALVARADO CAMPOS', 'BRENDA', 'ING-SIS-01'),
  ('70000003', '3', 'BARRAGAN CERDAN', 'CESAR ALBERTO', 'ING-SIS-01'),
  ('70000004', '4', 'BARRUETA MARCELLINI', 'CESAR RAFAEL', 'ING-SIS-01'),
  ('70000005', '5', 'CAJAS BERNARDO', 'JHAN CRHISTIAN', 'ING-SIS-01'),
  ('70000006', '6', 'CEFERINO OLORTIN', 'LEONARDO JAREN', 'ING-SIS-01'),
  ('70000007', '7', 'CUARITE ESTRADA', 'CARLOS MANUEL', 'ING-SIS-01'),
  ('70000008', '8', 'CUEVA SANTAMARIA', 'LEITO OSCAR', 'ING-SIS-01'),
  ('70000009', '9', 'DUEÑAS LOYOLA', 'YHOZIRA MILAGROS', 'ING-SIS-01'),
  ('70000010', '10', 'ESPINOZA CASTAÑEDA', 'ADAMARIS VALENTINA', 'ING-SIS-01'),
  ('70000011', '11', 'ESPINOZA DELGADO', 'MARCO NICCOLO', 'ING-SIS-01'),
  ('70000012', '12', 'ESTRADA RIVERA', 'JAMIL', 'ING-SIS-01'),
  ('70000013', '13', 'FERNANDEZ RAMOS', 'JUAN JOSE', 'ING-SIS-01'),
  ('70000014', '14', 'FRANCISCO ROJAS', 'DANIEL', 'ING-SIS-01'),
  ('70000015', '15', 'GODOY CONDEZO', 'ALEJANDRO JEANPIER', 'ING-SIS-01'),
  ('70000016', '16', 'HUANCAYA RECINES', 'ERICSSON JUNIOR', 'ING-SIS-01'),
  ('70000017', '17', 'LOZANO LEANDRO', 'TAYLOR GEOFRE', 'ING-SIS-01'),
  ('70000018', '18', 'MANZANO SOTO', 'FRANK DAYVIS', 'ING-SIS-01'),
  ('70000019', '19', 'MENDOZA LOPEZ', 'MARCO ANTONIO', 'ING-SIS-01'),
  ('70000020', '20', 'MENDOZA VILLANUEVA', 'MAYRA MIRIAM', 'ING-SIS-01'),
  ('70000021', '21', 'NALVARTE MANZANO', 'ORLANDO BRYAM', 'ING-SIS-01'),
  ('70000022', '22', 'PEÑA RAMÍREZ', 'KAROL ANDREA', 'ING-SIS-01'),
  ('70000023', '23', 'POMA RECINAS', 'LADY DAYANA', 'ING-SIS-01'),
  ('70000024', '24', 'POMA SANCHEZ', 'ROBERTO CARLOS', 'ING-SIS-01'),
  ('70000025', '25', 'QUIROZ LUNA', 'JULIO CESAR', 'ING-SIS-01'),
  ('70000026', '26', 'RAFAEL RAMON', 'HELI HIDETOSHI', 'ING-SIS-01'),
  ('70000027', '27', 'RIOS SALDAÑA', 'KLEYVIN ADIEL', 'ING-SIS-01'),
  ('70000028', '28', 'ROJAS MALDONADO', 'PERCY JOHAN', 'ING-SIS-01'),
  ('70000029', '29', 'SALAZAR TARAZONA', 'JORGE LUIS', 'ING-SIS-01'),
  ('70000030', '30', 'SANCHEZ CELIS', 'ALEXIS DEL PIERO', 'ING-SIS-01'),
  ('70000031', '31', 'SANTIAGO JUAN DE DIOS', 'YEZER', 'ING-SIS-01'),
  ('70000032', '32', 'SARAVIA LEON', 'WILLIAM ANTONIO', 'ING-SIS-01'),
  ('70000033', '33', 'SIMON GONZALES', 'RONALDO JHOSEP', 'ING-SIS-01'),
  ('70000034', '34', 'SORIA BLAS', 'LUSDITH DIANA', 'ING-SIS-01'),
  ('70000035', '35', 'TORRES PALOMINO', 'CARLOS ADOLFO ANTONIO', 'ING-SIS-01'),
  ('70000036', '36', 'TRUJILLO AVILA', 'MARCEL ALEXANDER JAVIER', 'ING-SIS-01'),
  ('70000037', '37', 'VALDIZAN ARCE', 'DIACK KENNEDY', 'ING-SIS-01'),
  ('70000038', '38', 'VERASTEGUI SANTIAGO', 'SILVANA DANITZA', 'ING-SIS-01'),
  ('70000039', '39', 'VILCA ROSAS', 'JOEL AUGUSTO', 'ING-SIS-01'),
  ('70000040', '40', 'ZEGARRA PIMENTEL', 'JHONNY CHRISTIAN', 'ING-SIS-01'),
  ('70000041', '41', 'ZEVALLOS SALAS', 'DIEGO ARNOLD', 'ING-SIS-01')
), ins as (
  insert into public.alumnos (dni, codigo, apellidos, nombres, email)
  select dni, codigo, apellidos, nombres, codigo || '@udh.edu.pe' from datos
  on conflict (dni) do update set codigo = excluded.codigo
  returning id, dni
)
insert into public.curso_alumno (curso_id, alumno_id, seccion)
select c.id, ins.id, case datos.curso when 'ING-SIS-03' then 'B' else 'A' end
  from ins
  join datos on datos.dni = ins.dni
  join public.cursos c on c.codigo = datos.curso
on conflict (curso_id, alumno_id) do nothing;

insert into public.dispositivos (id, nombre) values ('lab-1', 'Laboratorio 1 - ZKTeco MB10-VL')
on conflict (id) do nothing;
