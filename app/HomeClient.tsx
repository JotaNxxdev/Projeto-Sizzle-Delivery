'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { MapPin, Search, Star, Sparkles, Plus, UtensilsCrossed, Pizza, Beef, Fish, IceCreamCone } from 'lucide-react';
import type { MenuItem, Restaurant, SelectedOption } from '@/lib/types';
import type { ActivePromotion } from '@/lib/promotions';
import type { PopularMenuItem } from '@/lib/restaurants';
import { matchesCategory, type CategoryId } from '@/lib/categories';
import { formatCurrency } from '@/lib/format';
import { useCart } from '@/contexts/CartContext';
import FavoriteButton from '@/components/FavoriteButton';
import EmptyState from '@/components/ui/EmptyState';
import MenuItemOptionsModal from '@/components/MenuItemOptionsModal';

const CATEGORIES: { id: CategoryId; label: string; Icon: typeof Pizza }[] = [
  { id: 'pizza', label: 'Pizzas', Icon: Pizza },
  { id: 'lanches', label: 'Lanches', Icon: Beef },
  { id: 'japonesa', label: 'Japonesa', Icon: Fish },
  { id: 'brasileira', label: 'Brasileira', Icon: UtensilsCrossed },
  { id: 'doces', label: 'Doces', Icon: IceCreamCone },
];

export default function HomeClient({
  restaurants,
  promotions,
  popularItems,
}: {
  restaurants: Restaurant[];
  promotions: ActivePromotion[];
  popularItems: PopularMenuItem[];
}) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const { addItem } = useCart();
  const [optionsModalPick, setOptionsModalPick] = useState<PopularMenuItem | null>(null);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);

  // Busca client-side (não no page.tsx, que é cacheado/ISR e compartilhado
  // entre visitantes) — endereço é por usuário, nunca pode entrar nesse
  // cache. Usa a mesma API que a tela de endereços já usa.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/addresses')
      .then((res) => res.json())
      .then((data: { addresses?: { label: string; street: string; streetNumber: string; isDefault: boolean }[] }) => {
        if (cancelled) return;
        const addresses = data.addresses ?? [];
        const chosen = addresses.find((a) => a.isDefault) ?? addresses[0];
        setLocationLabel(chosen ? `${chosen.street}, ${chosen.streetNumber}` : null);
      })
      .catch(() => {
        if (!cancelled) setLocationLabel(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Restaurante com a melhor nota, aberto agora e com foto de verdade
  // cadastrada (nunca o placeholder) — vira o banner de topo da home.
  const heroRestaurant = useMemo(() => {
    const candidates = restaurants.filter((r) => r.isOpenNow && !r.image.startsWith('/placeholder-'));
    if (candidates.length === 0) return null;
    return [...candidates].sort((a, b) => b.rating - a.rating)[0];
  }, [restaurants]);

  function addPopularToCart(pick: PopularMenuItem, selectedOptions: SelectedOption[], unitPrice: number) {
    const { restaurant, item } = pick;
    const cartItemId =
      selectedOptions.length === 0
        ? item.id
        : `${item.id}:${selectedOptions
            .map((o) => o.valueId)
            .sort()
            .join(',')}`;

    addItem({
      cartItemId,
      menuItemId: item.id,
      name: item.name,
      price: unitPrice,
      image: item.image,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      deliveryFee: restaurant.deliveryFee,
      onlinePaymentEnabled: restaurant.onlinePaymentEnabled,
      minOrderValue: restaurant.minOrderValue,
      selectedOptions,
    });
  }

  function handleAddPopular(pick: PopularMenuItem) {
    if (pick.item.optionGroups.length > 0) {
      setOptionsModalPick(pick);
      return;
    }
    addPopularToCart(pick, [], pick.item.price);
  }

  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel || promotions.length === 0) return;

    const scrollSpeed = 0.6;
    const intervalTime = 20;
    const id = setInterval(() => {
      if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth) {
        carousel.scrollLeft = 0;
      } else {
        carousel.scrollLeft += scrollSpeed;
      }
    }, intervalTime);

    return () => clearInterval(id);
  }, [promotions.length]);

  const filteredRestaurants = useMemo(() => {
    const term = search.trim().toLowerCase();
    return restaurants.filter((restaurant) => {
      const inCategory = !activeCategory || matchesCategory(restaurant.category, activeCategory);
      const matchesSearch =
        !term ||
        restaurant.name.toLowerCase().includes(term) ||
        restaurant.category.toLowerCase().includes(term) ||
        restaurant.menu.some((item) => item.name.toLowerCase().includes(term));
      return inCategory && matchesSearch;
    });
  }, [restaurants, search, activeCategory]);

  // Botão que não leva a restaurante nenhum só atrapalha.
  const visibleCategories = useMemo(
    () => CATEGORIES.filter((category) => restaurants.some((restaurant) => matchesCategory(restaurant.category, category.id))),
    [restaurants]
  );

  function toggleCategory(categoryId: CategoryId) {
    setActiveCategory((prev) => (prev === categoryId ? null : categoryId));
  }

  return (
    <div className="screen">
      <header className="app-header">
        <div className="header-top">
          <img src="/logo-sizzle.svg" alt="Sizzle Logo" className="sizzle-logo-header" />
          <Link href="/profile/addresses" className="location-link">
            <MapPin className="location-icon" size={18} aria-hidden="true" />
            <span>{locationLabel ?? 'Selecionar endereço'}</span>
          </Link>
        </div>
        <div className="search-bar-container">
          <Search className="search-icon" size={18} aria-hidden="true" />
          <input
            type="text"
            className="search-bar"
            placeholder="Buscar por restaurante ou prato..."
            aria-label="Buscar por restaurante ou prato"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </header>

      <main className="app-main">
        {heroRestaurant && (
          <Link href={`/restaurants/${heroRestaurant.id}`} className="home-hero">
            <img src={heroRestaurant.image} alt="" className="home-hero-bg" aria-hidden="true" />
            <div className="home-hero-overlay" />
            <div className="home-hero-content">
              <span className="home-hero-badge">
                <Sparkles size={13} aria-hidden="true" /> Favorito da semana
              </span>
              <h2>{heroRestaurant.name}</h2>
              <p>
                <Star className="rating-icon" size={14} fill="#f5b400" aria-hidden="true" /> {heroRestaurant.rating} •{' '}
                {heroRestaurant.deliveryTime} •{' '}
                {heroRestaurant.deliveryFee > 0 ? formatCurrency(heroRestaurant.deliveryFee) : 'Entrega grátis'}
              </p>
              <span className="ui-button ui-button-primary ui-button-sm home-hero-cta">Ver cardápio</span>
            </div>
          </Link>
        )}

        <section className="category-list">
          {visibleCategories.map((category) => (
            <div
              key={category.id}
              className={`category-item${activeCategory === category.id ? ' active' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={activeCategory === category.id}
              onClick={() => toggleCategory(category.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  toggleCategory(category.id);
                }
              }}
            >
              <div className="category-icon-container">
                <category.Icon className="category-icon" size={22} aria-hidden="true" />
              </div>
              <span>{category.label}</span>
            </div>
          ))}
        </section>

        {promotions.length > 0 && (
          <section className="highlight-section">
            <h2>Destaques para você</h2>
            <div className="highlight-carousel" ref={carouselRef}>
              {promotions.map((promo) => (
                <Link href={`/restaurants/${promo.restaurantId}`} className="highlight-card" key={promo.id}>
                  {promo.imageUrl && <img src={promo.imageUrl} alt={promo.title} />}
                  <p className="highlight-text">{promo.title}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {popularItems.length > 0 && (
          <section className="popular-section">
            <h2>Mais pedidos</h2>
            <div className="popular-strip">
              {popularItems.map((pick) => (
                <div className="popular-card" key={`${pick.restaurant.id}:${pick.item.id}`}>
                  <Link href={`/restaurants/${pick.restaurant.id}`} className="popular-card-media">
                    <img src={pick.item.image} alt={pick.item.name} />
                  </Link>
                  <div className="popular-card-info">
                    <p className="popular-card-name">{pick.item.name}</p>
                    <p className="popular-card-restaurant">{pick.restaurant.name}</p>
                    <div className="popular-card-footer">
                      <span className="popular-card-price">{formatCurrency(pick.item.price)}</span>
                      <button
                        type="button"
                        className="popular-card-add"
                        aria-label={`Adicionar ${pick.item.name}`}
                        onClick={() => handleAddPopular(pick)}
                      >
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="restaurant-list">
          <h2>Restaurantes Próximos</h2>
          <div className="restaurant-grid">
            {filteredRestaurants.length === 0 ? (
              <EmptyState icon={Search} title="Nenhum restaurante encontrado" description="Tente buscar por outro nome, prato ou categoria." />
            ) : (
              filteredRestaurants.map((restaurant) => (
                <Link
                  key={restaurant.id}
                  href={`/restaurants/${restaurant.id}`}
                  className="restaurant-card"
                  style={!restaurant.isOpenNow ? { opacity: 0.6 } : undefined}
                >
                  <div className="restaurant-card-media">
                    <img src={restaurant.image} alt={restaurant.name} />
                    <FavoriteButton restaurantId={restaurant.id} />
                    {!restaurant.isOpenNow && <span className="restaurant-card-closed">Fechado</span>}
                  </div>
                  <div className="card-info">
                    <h3>{restaurant.name}</h3>
                    <p className="details">
                      <Star className="rating-icon" size={14} fill="#f5b400" aria-hidden="true" /> {restaurant.rating} •{' '}
                      {restaurant.deliveryTime} •{' '}
                      {restaurant.deliveryFee > 0 ? formatCurrency(restaurant.deliveryFee) : 'Entrega grátis'}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>
      </main>

      {optionsModalPick && (
        <MenuItemOptionsModal
          item={optionsModalPick.item}
          onClose={() => setOptionsModalPick(null)}
          onConfirm={(selectedOptions, unitPrice) => {
            addPopularToCart(optionsModalPick, selectedOptions, unitPrice);
            setOptionsModalPick(null);
          }}
        />
      )}
    </div>
  );
}
