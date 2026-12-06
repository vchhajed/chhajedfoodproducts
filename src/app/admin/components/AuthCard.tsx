import Link from 'next/link';

/** Split-screen frame shared by the sign-in and invitation pages. */
export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="hidden lg:flex flex-col justify-between bg-secondary text-secondary-foreground p-12">
        <div>
          <p className="font-headline text-2xl font-bold">Chhajed Food Products</p>
          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-accent">Admin portal</p>
        </div>
        <div className="max-w-sm">
          <p className="font-headline text-3xl leading-snug">
            Products, buyers and enquiries, in one place.
          </p>
          <p className="mt-4 text-sm text-secondary-foreground/70 font-body">
            Sign in with the email and password you set from your invitation. Your access depends on
            the sections the administrator gave you.
          </p>
        </div>
        <p className="text-xs text-secondary-foreground/50 font-body">
          Pune · B2B dips, spreads, syrups &amp; chatnis
        </p>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-6 text-center">
            <p className="font-headline text-xl font-bold text-foreground">Chhajed Food Products</p>
            <p className="text-[11px] uppercase tracking-[0.2em] text-primary">Admin portal</p>
          </div>
          <div className="bg-card border border-border rounded-2xl shadow-warm-lg p-8">
            <h1 className="font-headline text-2xl font-bold text-foreground">{title}</h1>
            <p className="font-body text-sm text-muted-foreground mt-1 mb-6">{subtitle}</p>
            {children}
          </div>
          <div className="mt-6 text-center">
            <Link
              href="/homepage"
              className="text-xs font-body text-muted-foreground hover:text-foreground"
            >
              &larr; Back to website
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export const inputCls =
  'w-full px-3 py-2.5 rounded-lg border border-border bg-background text-foreground font-body text-sm focus:outline-none focus:ring-2 focus:ring-primary';
export const labelCls = 'block text-xs font-body font-medium text-muted-foreground mb-1';
export const primaryBtn =
  'w-full px-4 py-2.5 rounded-lg bg-primary text-primary-foreground font-cta font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
export const errorCls =
  'text-xs font-body text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2';
