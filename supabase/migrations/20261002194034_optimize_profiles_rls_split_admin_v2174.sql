
-- Preserve the existing admin semantics while avoiding two permissive SELECT
-- policies on profiles. profiles_select already covers admin SELECT access.
DROP POLICY profiles_admin_all ON public.profiles;

CREATE POLICY profiles_admin_insert
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK ((SELECT private."current_role"()) = 'admin'::text);

CREATE POLICY profiles_admin_update
ON public.profiles
FOR UPDATE
TO authenticated
USING ((SELECT private."current_role"()) = 'admin'::text)
WITH CHECK ((SELECT private."current_role"()) = 'admin'::text);

CREATE POLICY profiles_admin_delete
ON public.profiles
FOR DELETE
TO authenticated
USING ((SELECT private."current_role"()) = 'admin'::text);
