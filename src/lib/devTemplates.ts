export type DevTemplateId = 'blank' | 'store' | 'portfolio' | 'landing' | 'dashboard';

export interface DevTemplateMeta {
  id: DevTemplateId;
  labelPt: string;
  labelEn: string;
  labelEs: string;
  labelFr: string;
  descPt: string;
  descEn: string;
  descEs: string;
  descFr: string;
  defaultName: string;
}

export const DEV_TEMPLATES: DevTemplateMeta[] = [
  {
    id: 'blank',
    labelPt: 'Em branco',
    labelEn: 'Blank',
    labelEs: 'En blanco',
    labelFr: 'Vide',
    descPt: 'Comece do zero com as perguntas da IA.',
    descEn: 'Start from scratch with AI guidance.',
    descEs: 'Empieza desde cero con la guía de la IA.',
    descFr: 'Partez de zéro avec l’aide de l’IA.',
    defaultName: 'meu-projeto',
  },
  {
    id: 'store',
    labelPt: 'Loja',
    labelEn: 'Store',
    labelEs: 'Tienda',
    labelFr: 'Boutique',
    descPt: 'Catálogo, filtros, carrinho lateral e resumo do pedido.',
    descEn: 'Catalog, filters, cart drawer, and order summary.',
    descEs: 'Catálogo, filtros, carrito lateral y resumen.',
    descFr: 'Catalogue, filtres, panier latéral et récapitulatif.',
    defaultName: 'minha-loja',
  },
  {
    id: 'portfolio',
    labelPt: 'Portfólio',
    labelEn: 'Portfolio',
    labelEs: 'Portafolio',
    labelFr: 'Portfolio',
    descPt: 'Apresentação, projetos com filtro e formulário de contato.',
    descEn: 'Intro, filterable projects, and contact form.',
    descEs: 'Presentación, proyectos filtrables y contacto.',
    descFr: 'Présentation, projets filtrables et contact.',
    defaultName: 'meu-portfolio',
  },
  {
    id: 'landing',
    labelPt: 'Landing Page',
    labelEn: 'Landing Page',
    labelEs: 'Landing Page',
    labelFr: 'Page de présentation',
    descPt: 'Hero forte, benefícios, etapas, perguntas frequentes e contato.',
    descEn: 'Strong hero, benefits, steps, FAQ, and contact.',
    descEs: 'Hero, beneficios, pasos, preguntas frecuentes y contacto.',
    descFr: 'Hero, avantages, étapes, FAQ et contact.',
    defaultName: 'minha-landing',
  },
  {
    id: 'dashboard',
    labelPt: 'Painel',
    labelEn: 'Dashboard',
    labelEs: 'Panel',
    labelFr: 'Tableau de bord',
    descPt: 'Navegação lateral, abas internas, tabela editável e filtros.',
    descEn: 'Sidebar navigation, internal tabs, editable table, and filters.',
    descEs: 'Navegación lateral, pestañas internas y tabla filtrable.',
    descFr: 'Navigation latérale, onglets internes et tableau filtrable.',
    defaultName: 'meu-painel',
  },
];

function makeBaseConfigFiles(projectName: string, title: string): Record<string, string> {
  const safeName = projectName
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'vortex-site';

  return {
    'package.json': JSON.stringify(
      {
        name: safeName,
        private: true,
        version: '1.0.0',
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'vite build',
          preview: 'vite preview',
        },
        dependencies: {
          react: '^19.0.0',
          'react-dom': '^19.0.0',
          'lucide-react': '^0.546.0',
          'framer-motion': '^12.0.0',
        },
        devDependencies: {
          '@vitejs/plugin-react': '^4.3.4',
          '@tailwindcss/vite': '^4.0.0',
          '@types/react': '^19.0.0',
          '@types/react-dom': '^19.0.0',
          tailwindcss: '^4.0.0',
          typescript: '^5.7.2',
          vite: '^6.0.0',
        },
      },
      null,
      2
    ),
    'vite.config.ts': `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
`,
    'tsconfig.json': JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          skipLibCheck: true,
          moduleResolution: 'bundler',
          allowImportingTsExtensions: true,
          isolatedModules: true,
          moduleDetection: 'force',
          noEmit: true,
          jsx: 'react-jsx',
          strict: true,
        },
        include: ['src'],
      },
      null,
      2
    ),
    'index.html': `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
  </head>
  <body class="bg-zinc-950 text-zinc-100 antialiased">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    'src/index.css': `@import "tailwindcss";

html {
  scroll-behavior: smooth;
}
`,
    'src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`,
  };
}

function buildStoreTemplate(projectName: string): Record<string, string> {
  const year = new Date().getFullYear();
  return {
    ...makeBaseConfigFiles(projectName, projectName),
    'src/data/catalog.ts': `export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  priceLabel: string;
  priceValue: number | null;
  description: string;
  accentFrom: string;
  accentTo: string;
}

// Substitua pelos seus produtos, fotos e preços reais.
export const STORE_CATEGORIES = ['Todos', 'Destaque', 'Novidades', 'Essenciais'];

export const INITIAL_PRODUCTS: CatalogProduct[] = [
  {
    id: 'item-1',
    name: 'Produto 1',
    category: 'Destaque',
    priceLabel: 'Defina o preço',
    priceValue: null,
    description: 'Descreva os materiais, medidas e diferenciais reais deste produto.',
    accentFrom: '#27272a',
    accentTo: '#3f3f46',
  },
  {
    id: 'item-2',
    name: 'Produto 2',
    category: 'Novidades',
    priceLabel: 'Defina o preço',
    priceValue: null,
    description: 'Adicione uma descrição objetiva com as informações reais para o cliente.',
    accentFrom: '#1f2937',
    accentTo: '#334155',
  },
  {
    id: 'item-3',
    name: 'Produto 3',
    category: 'Essenciais',
    priceLabel: 'Defina o preço',
    priceValue: null,
    description: 'Envie suas fotos reais para substituir esta arte ilustrativa.',
    accentFrom: '#2e1065',
    accentTo: '#4c1d95',
  },
];
`,
    'src/components/Header.tsx': `import React from 'react';
import { ShoppingBag, Store } from 'lucide-react';

interface HeaderProps {
  brandName: string;
  cartCount: number;
  onOpenCart: () => void;
}

export const Header: React.FC<HeaderProps> = ({ brandName, cartCount, onOpenCart }) => {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a href="#inicio" className="flex items-center gap-2 text-sm font-semibold text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400">
            <Store className="h-4 w-4" />
          </span>
          <span className="truncate">{brandName}</span>
        </a>

        <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-400 sm:flex">
          <a href="#catalogo" className="transition-colors hover:text-white">Catálogo</a>
          <a href="#sobre" className="transition-colors hover:text-white">Sobre</a>
          <a href="#contato" className="transition-colors hover:text-white">Contato</a>
        </nav>

        <button
          type="button"
          onClick={onOpenCart}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
        >
          <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
          <span>Sacola ({cartCount})</span>
        </button>
      </div>
    </header>
  );
};
`,
    'src/components/CartDrawer.tsx': `import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import type { CatalogProduct } from '../data/catalog';

export interface CartItem {
  product: CatalogProduct;
  qty: number;
}

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemove,
  onCheckout,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22 }}
            className="relative z-10 flex h-full w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-950 p-5"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-sm font-semibold text-white">Sua sacola</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar sacola"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto py-4">
              {items.length === 0 ? (
                <p className="text-xs text-zinc-400">Nenhum item adicionado ainda.</p>
              ) : (
                items.map(({ product, qty }) => (
                  <div
                    key={product.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{product.name}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{product.priceLabel}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          aria-label="Diminuir quantidade"
                          className="rounded border border-zinc-700 p-1 text-zinc-300 hover:bg-zinc-800"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-medium text-white tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label="Aumentar quantidade"
                          className="rounded border border-zinc-700 p-1 text-zinc-300 hover:bg-zinc-800"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(product.id)}
                      aria-label="Remover item"
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <button
                type="button"
                disabled={items.length === 0}
                onClick={onCheckout}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-40"
              >
                Solicitar orçamento do pedido
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
`,
    'src/App.tsx': `import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Mail, Plus } from 'lucide-react';
import { CartDrawer, type CartItem } from './components/CartDrawer';
import { Header } from './components/Header';
import { INITIAL_PRODUCTS, STORE_CATEGORIES, type CatalogProduct } from './data/catalog';

const BRAND_NAME = '${projectName}';
const CURRENT_YEAR = ${year};

export default function App() {
  const [category, setCategory] = useState('Todos');
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderMessage, setOrderMessage] = useState('');

  const visibleProducts = useMemo(
    () =>
      category === 'Todos'
        ? INITIAL_PRODUCTS
        : INITIAL_PRODUCTS.filter((p) => p.category === category),
    [category]
  );

  const totalCount = cart.reduce((acc, item) => acc + item.qty, 0);

  const addToCart = (product: CatalogProduct) => {
    setOrderMessage('');
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) => (i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== id));
  };

  return (
    <div id="inicio" className="min-h-screen overflow-x-hidden bg-zinc-950 text-zinc-100">
      <Header
        brandName={BRAND_NAME}
        cartCount={totalCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="py-14 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="max-w-2xl"
          >
            <span className="inline-block rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
              Base pronta de loja
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-5xl">
              {BRAND_NAME}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
              Personalize esta vitrine com seus produtos, preços reais, fotos próprias e canais de atendimento.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#catalogo"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <span>Explorar catálogo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="#contato"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                <span>Falar com a loja</span>
              </a>
            </div>
          </motion.div>
        </section>

        <section id="catalogo" className="border-t border-zinc-800 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-white">Catálogo</h2>
            <div className="flex flex-wrap gap-2">
              {STORE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={\`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors \${
                    category === cat
                      ? 'bg-emerald-600 text-white'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                  }\`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => (
              <motion.article
                key={product.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60"
              >
                <div
                  className="relative flex h-44 items-end p-3"
                  style={{
                    background: \`linear-gradient(135deg, \${product.accentFrom}, \${product.accentTo})\`,
                  }}
                >
                  <span className="rounded bg-black/55 px-2 py-0.5 text-[10px] font-medium text-zinc-200">
                    Imagem ilustrativa
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{product.name}</h3>
                    <span className="text-[11px] text-zinc-400">{product.category}</span>
                  </div>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-zinc-400">
                    {product.description}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800 pt-3">
                    <span className="text-xs font-medium text-emerald-300">
                      {product.priceLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-600"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          {orderMessage && (
            <div className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{orderMessage}</span>
            </div>
          )}
        </section>

        <section id="sobre" className="border-t border-zinc-800 py-12">
          <h2 className="text-xl font-semibold text-white">Sobre a marca</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Informe aqui a história real da sua loja, formas de entrega, prazos e política de troca. Nenhuma métrica ou avaliação fictícia foi incluída.
          </p>
        </section>

        <section id="contato" className="border-t border-zinc-800 py-12">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <Mail className="h-4 w-4 text-emerald-400" />
              <span>Contato</span>
            </h2>
            <p className="mt-2 text-xs text-zinc-400">
              Peça para a IA adicionar seu e-mail, WhatsApp, endereço comercial e horário real de atendimento.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 py-6 text-center text-xs text-zinc-500">
        © {CURRENT_YEAR} {BRAND_NAME}.
      </footer>

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateQty}
        onRemove={removeItem}
        onCheckout={() => {
          setCartOpen(false);
          setOrderMessage(
            \`Pedido preparado com \${totalCount} item(ns). Conecte seu WhatsApp ou checkout real para finalizar.\`
          );
        }}
      />
    </div>
  );
}
`,
  };
}

function buildPortfolioTemplate(projectName: string): Record<string, string> {
  const year = new Date().getFullYear();
  return {
    ...makeBaseConfigFiles(projectName, projectName),
    'src/data/projects.ts': `export interface PortfolioItem {
  id: string;
  title: string;
  area: string;
  summary: string;
  details: string;
}

export const PORTFOLIO_AREAS = ['Todos', 'Web', 'Design', 'Automação'];

// Substitua pelos seus projetos reais e envie suas capturas de tela.
export const PORTFOLIO_ITEMS: PortfolioItem[] = [
  {
    id: 'p1',
    title: 'Projeto em destaque 1',
    area: 'Web',
    summary: 'Substitua pelo título, problema resolvido e tecnologias reais usadas.',
    details: 'Espaço reservado para detalhar sua participação, decisões técnicas e resultados comprováveis.',
  },
  {
    id: 'p2',
    title: 'Projeto em destaque 2',
    area: 'Design',
    summary: 'Substitua pela descrição real deste trabalho e link oficial.',
    details: 'Envie imagens próprias para exibir aqui em vez do cartão ilustrativo.',
  },
  {
    id: 'p3',
    title: 'Projeto em destaque 3',
    area: 'Automação',
    summary: 'Explique o objetivo do projeto e como ele ajudou o usuário final.',
    details: 'Você pode pedir à IA para adicionar novas seções ou remover qualquer cartão.',
  },
];
`,
    'src/App.tsx': `import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Code2, Send, X } from 'lucide-react';
import { PORTFOLIO_AREAS, PORTFOLIO_ITEMS, type PortfolioItem } from './data/projects';

const OWNER_NAME = '${projectName}';
const CURRENT_YEAR = ${year};

export default function App() {
  const [area, setArea] = useState('Todos');
  const [selected, setSelected] = useState<PortfolioItem | null>(null);
  const [sent, setSent] = useState(false);

  const items = useMemo(
    () => (area === 'Todos' ? PORTFOLIO_ITEMS : PORTFOLIO_ITEMS.filter((i) => i.area === area)),
    [area]
  );

  return (
    <div id="inicio" className="min-h-screen overflow-x-hidden bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="#inicio" className="flex items-center gap-2 text-sm font-semibold text-white">
            <Code2 className="h-4 w-4 text-sky-400" />
            <span>{OWNER_NAME}</span>
          </a>
          <nav className="flex items-center gap-5 text-xs font-medium text-zinc-400">
            <a href="#projetos" className="hover:text-white">Projetos</a>
            <a href="#contato" className="hover:text-white">Contato</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        <section className="py-16 sm:py-24">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="max-w-2xl"
          >
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
              {OWNER_NAME}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400 sm:text-base">
              Apresente aqui sua atuação profissional, especialidades e projetos reais. Números e depoimentos foram omitidos até você informar dados reais.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#projetos"
                className="rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500"
              >
                Ver projetos
              </a>
              <a
                href="#contato"
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                Entrar em contato
              </a>
            </div>
          </motion.div>
        </section>

        <section id="projetos" className="border-t border-zinc-800 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-white">Projetos</h2>
            <div className="flex flex-wrap gap-2">
              {PORTFOLIO_AREAS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setArea(item)}
                  className={\`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors \${
                    area === item
                      ? 'bg-sky-600 text-white'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                  }\`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                onClick={() => setSelected(item)}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 text-left transition-colors hover:border-sky-500/60"
              >
                <div className="flex h-32 items-end bg-gradient-to-br from-zinc-800 to-slate-900 p-3">
                  <span className="rounded bg-black/55 px-2 py-0.5 text-[10px] text-zinc-200">
                    Imagem ilustrativa
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-sky-400">{item.area}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{item.summary}</p>
                </div>
              </motion.button>
            ))}
          </div>
        </section>

        <section id="contato" className="border-t border-zinc-800 py-12">
          <div className="max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <h2 className="text-lg font-semibold text-white">Contato</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Formulário demonstrativo local. Peça à IA para integrar seu e-mail ou serviço de envio.
            </p>
            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
            >
              <input
                type="text"
                required
                placeholder="Seu nome"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
              <input
                type="email"
                required
                placeholder="Seu e-mail"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
              <textarea
                rows={3}
                required
                placeholder="Como posso ajudar?"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Enviar mensagem</span>
              </button>
              {sent && (
                <p className="text-xs text-emerald-400">Mensagem registrada localmente.</p>
              )}
            </form>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 py-6 text-center text-xs text-zinc-500">
        © {CURRENT_YEAR} {OWNER_NAME}.
      </footer>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-sky-400">{selected.area}</span>
                <h3 className="text-base font-semibold text-white">{selected.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Fechar detalhes"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-zinc-300">{selected.details}</p>
          </div>
        </div>
      )}
    </div>
  );
}
`,
  };
}

function buildLandingTemplate(projectName: string): Record<string, string> {
  const year = new Date().getFullYear();
  return {
    ...makeBaseConfigFiles(projectName, projectName),
    'src/App.tsx': `import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, ChevronDown, Layers } from 'lucide-react';

const BRAND_NAME = '${projectName}';
const CURRENT_YEAR = ${year};

const FAQS = [
  {
    q: 'Como personalizar os textos e cores?',
    a: 'Informe no chat o nome real do seu negócio, cores preferidas e os benefícios verdadeiros do seu produto ou serviço.',
  },
  {
    q: 'Posso enviar minhas próprias fotos?',
    a: 'Sim. Envie suas imagens ou indique o que deseja substituir para atualizar as seções visuais.',
  },
];

export default function App() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [submitted, setSubmitted] = useState(false);

  return (
    <div id="inicio" className="min-h-screen overflow-x-hidden bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="#inicio" className="flex items-center gap-2 text-sm font-semibold text-white">
            <Layers className="h-4 w-4 text-rose-400" />
            <span>{BRAND_NAME}</span>
          </a>
          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-400 sm:flex">
            <a href="#beneficios" className="hover:text-white">Diferenciais</a>
            <a href="#como-funciona" className="hover:text-white">Como funciona</a>
            <a href="#faq" className="hover:text-white">Perguntas</a>
          </nav>
          <a
            href="#contato"
            className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Começar
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="grid grid-cols-1 items-center gap-10 py-14 lg:grid-cols-2 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Apresente sua solução com clareza
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Esta landing page está pronta para receber sua proposta real, diferenciais objetivos e canal oficial de contato, sem dados inventados.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#contato"
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <span>Solicitar contato</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="#como-funciona"
                className="inline-flex items-center rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Ver etapas
              </a>
            </div>
          </motion.div>

          <div className="flex min-h-[240px] items-end rounded-3xl border border-zinc-800 bg-gradient-to-br from-rose-950/60 via-zinc-900 to-zinc-950 p-5">
            <span className="rounded bg-black/55 px-2.5 py-1 text-[11px] text-zinc-200">
              Imagem ilustrativa — substitua pela sua foto real
            </span>
          </div>
        </section>

        <section id="beneficios" className="border-t border-zinc-800 py-14">
          <h2 className="text-2xl font-semibold text-white">Diferenciais</h2>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {[
              { title: 'Estrutura modular', desc: 'Componentes separados e fáceis de manter em React e Tailwind.' },
              { title: 'Responsivo', desc: 'Pensado para funcionar bem no computador e no celular.' },
              { title: 'Sem dados fictícios', desc: 'Espaços claros para inserir apenas informações verdadeiras.' },
            ].map((b) => (
              <div key={b.title} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
                <CheckCircle2 className="h-4 w-4 text-rose-400" />
                <h3 className="mt-3 text-sm font-semibold text-white">{b.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{b.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="border-t border-zinc-800 py-14">
          <h2 className="text-2xl font-semibold text-white">Como funciona</h2>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {['Defina seu objetivo', 'Personalize com seus dados', 'Publique com segurança'].map(
              (step, idx) => (
                <div key={step} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
                  <span className="font-mono text-xs text-rose-400">0{idx + 1}</span>
                  <h3 className="mt-2 text-sm font-semibold text-white">{step}</h3>
                </div>
              )
            )}
          </div>
        </section>

        <section id="faq" className="border-t border-zinc-800 py-14">
          <h2 className="text-2xl font-semibold text-white">Perguntas frequentes</h2>
          <div className="mt-6 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/50">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={\`h-4 w-4 shrink-0 text-zinc-400 transition-transform \${isOpen ? 'rotate-180' : ''}\`}
                    />
                  </button>
                  {isOpen && (
                    <p className="border-t border-zinc-800 px-5 py-3 text-xs leading-relaxed text-zinc-400">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section id="contato" className="border-t border-zinc-800 py-14">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8">
            <h2 className="text-xl font-semibold text-white">Fale com {BRAND_NAME}</h2>
            <form
              className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                setSubmitted(true);
              }}
            >
              <input
                type="text"
                required
                placeholder="Seu nome"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
              />
              <input
                type="email"
                required
                placeholder="Seu e-mail"
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Enviar contato
              </button>
            </form>
            {submitted && (
              <p className="mt-3 text-xs text-emerald-400">
                Solicitação registrada localmente. Conecte um serviço de e-mail para receber envios reais.
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 py-6 text-center text-xs text-zinc-500">
        © {CURRENT_YEAR} {BRAND_NAME}.
      </footer>
    </div>
  );
}
`,
  };
}

function buildDashboardTemplate(projectName: string): Record<string, string> {
  const year = new Date().getFullYear();
  return {
    ...makeBaseConfigFiles(projectName, projectName),
    'src/App.tsx': `import React, { useMemo, useState } from 'react';
import { LayoutDashboard, ListChecks, Plus, Settings, Trash2 } from 'lucide-react';

interface TaskRow {
  id: string;
  title: string;
  status: 'Pendente' | 'Em andamento' | 'Concluído';
}

const APP_NAME = '${projectName}';
const CURRENT_YEAR = ${year};

export default function App() {
  const [activePage, setActivePage] = useState<'overview' | 'tasks' | 'settings'>('overview');
  const [rows, setRows] = useState<TaskRow[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [filter, setFilter] = useState<'Todos' | TaskRow['status']>('Todos');

  const visibleRows = useMemo(
    () => (filter === 'Todos' ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter]
  );

  const pendingCount = rows.filter((r) => r.status === 'Pendente').length;
  const doneCount = rows.filter((r) => r.status === 'Concluído').length;

  const addRow = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) return;
    setRows((prev) => [{ id: String(Date.now()), title: clean, status: 'Pendente' }, ...prev]);
    setNewTitle('');
  };

  const cycleStatus = (id: string) => {
    const order: TaskRow['status'][] = ['Pendente', 'Em andamento', 'Concluído'];
    setRows((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: order[(order.indexOf(r.status) + 1) % order.length] } : r
      )
    );
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-zinc-950 text-zinc-100 md:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800 bg-zinc-900/70 p-4 md:w-60 md:border-r md:border-b-0">
        <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-white">
          <LayoutDashboard className="h-4 w-4 text-amber-400" />
          <span className="truncate">{APP_NAME}</span>
        </div>
        <nav className="flex flex-row gap-1 md:flex-col">
          {(
            [
              { id: 'overview', label: 'Visão geral', Icon: LayoutDashboard },
              { id: 'tasks', label: 'Registros', Icon: ListChecks },
              { id: 'settings', label: 'Ajustes', Icon: Settings },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActivePage(id)}
              className={\`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors \${
                activePage === id
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-white'
              }\`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <p className="mt-auto hidden pt-6 text-[10.5px] text-zinc-500 md:block">
          © {CURRENT_YEAR} {APP_NAME}
        </p>
      </aside>

      <main className="min-w-0 flex-1 p-5 sm:p-8">
        {activePage === 'overview' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-xl font-semibold text-white">Visão geral</h1>
              <p className="mt-1 text-xs text-zinc-400">
                Os indicadores abaixo usam somente os registros reais adicionados nesta sessão.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                <p className="text-xs text-zinc-400">Total de registros</p>
                <p className="mt-2 text-2xl font-bold text-white tabular-nums">{rows.length}</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                <p className="text-xs text-zinc-400">Pendentes</p>
                <p className="mt-2 text-2xl font-bold text-amber-300 tabular-nums">{pendingCount}</p>
              </div>
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                <p className="text-xs text-zinc-400">Concluídos</p>
                <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">{doneCount}</p>
              </div>
            </div>
          </div>
        )}

        {activePage === 'tasks' && (
          <div className="space-y-5">
            <h1 className="text-xl font-semibold text-white">Registros</h1>
            <form onSubmit={addRow} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Adicionar novo registro real..."
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {(['Todos', 'Pendente', 'Em andamento', 'Concluído'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilter(status)}
                  className={\`rounded-lg px-3 py-1.5 text-xs font-medium \${
                    filter === status
                      ? 'bg-zinc-800 text-white'
                      : 'border border-zinc-800 text-zinc-400 hover:text-white'
                  }\`}
                >
                  {status}
                </button>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
              {visibleRows.length === 0 ? (
                <p className="p-6 text-center text-xs text-zinc-500">
                  Nenhum registro ainda. Adicione o primeiro item acima.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {visibleRows.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="truncate text-xs font-medium text-white">{row.title}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => cycleStatus(row.id)}
                          className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                        >
                          {row.status}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          aria-label="Excluir registro"
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activePage === 'settings' && (
          <div className="max-w-lg space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <h1 className="text-lg font-semibold text-white">Ajustes do painel</h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              Conecte este painel a uma API ou banco de dados real quando precisar salvar registros entre sessões.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
`,
  };
}

export function getDevTemplateFiles(
  templateId: DevTemplateId,
  projectName: string
): Record<string, string> {
  const cleanName = projectName.trim() || 'meu-projeto';
  switch (templateId) {
    case 'store':
      return buildStoreTemplate(cleanName);
    case 'portfolio':
      return buildPortfolioTemplate(cleanName);
    case 'landing':
      return buildLandingTemplate(cleanName);
    case 'dashboard':
      return buildDashboardTemplate(cleanName);
    case 'blank':
    default:
      return {};
  }
}
