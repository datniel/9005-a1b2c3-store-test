import { Link, NavLink, Route, Routes } from 'react-router-dom';
import ProductDetailPage from './pages/ProductDetailPage';
import MoreProductsPage from './pages/MoreProductsPage';
import { LANGS, useI18n } from './i18n';

export default function App() {
  const { t, lang, setLang } = useI18n();

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">N</span>
            {t.storeName}
          </Link>
          <div className="topbar-right">
            <nav className="nav">
              <NavLink to="/" end>
                {t.nav.featured}
              </NavLink>
              <NavLink to="/productos">{t.nav.more}</NavLink>
            </nav>
            <div className="lang-switch" role="group" aria-label={t.nav.language}>
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  lang={l.code}
                  title={l.name}
                  aria-pressed={lang === l.code}
                  className={lang === l.code ? 'active' : ''}
                  onClick={() => setLang(l.code)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<ProductDetailPage />} />
          <Route path="/productos" element={<MoreProductsPage />} />
          <Route path="/productos/:id" element={<ProductDetailPage />} />
          <Route
            path="*"
            element={
              <div className="page-status">
                <p>{t.common.notFound}</p>
                <Link className="btn btn-primary" to="/">
                  {t.common.goHome}
                </Link>
              </div>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
