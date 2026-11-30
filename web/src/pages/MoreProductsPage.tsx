import { Link } from 'react-router-dom';
import { useGetProductsQuery } from '../store/api';
import { useI18n } from '../i18n';

/** Página adicional: lista los demás productos (sin el destacado de la portada). */
export default function MoreProductsPage() {
  const { t, formatMoney, productText } = useI18n();
  const { data: products, isLoading, isError, refetch } = useGetProductsQuery();

  if (isLoading) return <div className="page-status">{t.list.loading}</div>;
  if (isError || !products) {
    return (
      <div className="page-status">
        <p>{t.list.loadError}</p>
        <button className="btn btn-ghost" onClick={() => refetch()}>
          {t.common.retry}
        </button>
      </div>
    );
  }

  const others = products.slice(1);

  return (
    <>
      <header className="page-heading">
        <h1>{t.list.title}</h1>
        <p>{t.list.subtitle}</p>
      </header>

      {others.length === 0 ? (
        <p className="empty">{t.list.empty}</p>
      ) : (
        <ul className="product-grid">
          {others.map((product) => {
            const outOfStock = product.stock <= 0;
            const { name, description } = productText(product);
            return (
              <li key={product.id}>
                <Link className="product-tile" to={`/productos/${product.id}`}>
                  <div className="tile-media">
                    {product.imageUrl ? (
                      <img src={product.imageUrl} alt="" loading="lazy" />
                    ) : (
                      <div className="img-placeholder" aria-hidden="true" />
                    )}
                    {outOfStock && <span className="tile-badge">{t.product.outOfStock}</span>}
                  </div>
                  <div className="tile-body">
                    <h2>{name}</h2>
                    <p className="tile-desc">{description}</p>
                    <div className="tile-footer">
                      <span className="tile-price">{formatMoney(product.price)}</span>
                      <span className={`tile-stock ${outOfStock ? 'out' : ''}`}>
                        {outOfStock ? t.list.noStock : t.list.availableShort(product.stock)}
                      </span>
                    </div>
                    <span className="tile-cta">{t.list.seeDetail}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
