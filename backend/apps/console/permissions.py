from rest_framework.permissions import BasePermission


def employer_company(user):
    """The company an employer manages, else None. New employers work right away on a company page of their own;
    only an account an admin rejected is locked out."""
    if not (user and user.is_authenticated and user.is_employer and user.is_active):
        return None
    p = getattr(user, "employer_profile", None)
    if not p or p.status == "rejected":
        return None
    if not p.company_id:
        from .views import own_company
        own_company(p)
    return p.company


class IsEmployer(BasePermission):
    message = "Only employer accounts can use the employer panel."

    def has_permission(self, request, view):
        return employer_company(request.user) is not None


class IsStaff(BasePermission):
    message = "Admins only."

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.is_staff)
