import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native';
import { fetchPokemonByNameOrId, fetchPokemonPage } from '../api/pokeApi';
import { EmptyState } from '../components/EmptyState';
import { PokemonCard } from '../components/PokemonCard';
import { SearchBar } from '../components/SearchBar';
import { TypeFilter } from '../components/TypeFilter';
import { PokemonSummary, PokemonTypeName } from '../types/pokemon';


const PAGE_SIZE = 24;

type Props = {
  onSelectPokemon: (pokemon: PokemonSummary) => void;
};

export function HomeScreen({ onSelectPokemon }: Props) {
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 2 : width >= 640 ? 1 : 1;
  const [pokemons, setPokemons] = useState<PokemonSummary[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [selectedType, setSelectedType] = useState<PokemonTypeName | 'all'>('all');
  const [search, setSearch] = useState('');
  const [remoteSearch, setRemoteSearch] = useState<PokemonSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (nextOffset = 0, replace = false) => {
    const page = await fetchPokemonPage(PAGE_SIZE, nextOffset);
    setPokemons((current) => {
      const next = replace ? page.items : [...current, ...page.items];
      const unique = new Map(next.map((item) => [item.id, item]));
      return Array.from(unique.values()).sort((a, b) => a.id - b.id);
    });
    setOffset(page.nextOffset ?? nextOffset + PAGE_SIZE);
    setHasMore(page.nextOffset !== null);
  }, []);

  const boot = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      setRemoteSearch(null);
      await loadPage(0, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os Pokémon.');
    } finally {
      setLoading(false);
    }
  }, [loadPage]);

  useEffect(() => {
    boot();
  }, [boot]);

  const isSearchActive = search.trim().length > 0;

  const handleChangeSearch = (value: string) => {
    setSearch(value);

    if (remoteSearch) {
      setRemoteSearch(null);
    }

    if (error) {
      setError(null);
    }
  };

  const filteredPokemons = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const source = remoteSearch ? [remoteSearch] : pokemons;

    return source.filter((pokemon) => {
      const byType = selectedType === 'all' || pokemon.types.includes(selectedType);
      const bySearch =
        normalizedSearch.length === 0 ||
        pokemon.name.includes(normalizedSearch) ||
        pokemon.displayName.toLowerCase().includes(normalizedSearch) ||
        String(pokemon.id) === normalizedSearch ||
        String(pokemon.id).padStart(3, '0') === normalizedSearch;

      return byType && bySearch;
    });
  }, [pokemons, remoteSearch, search, selectedType]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      setError(null);
      setSearch('');
      setSelectedType('all');
      setRemoteSearch(null);
      await loadPage(0, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar os dados.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore || loading || searching || remoteSearch || isSearchActive) return;

    try {
      setLoadingMore(true);
      setError(null);
      await loadPage(offset, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar mais Pokémon.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSearch = async () => {
    const value = search.trim().toLowerCase();
    if (!value) {
      setRemoteSearch(null);
      return;
    }

    const localResult = pokemons.find(
      (pokemon) => pokemon.name === value || String(pokemon.id) === value || String(pokemon.id).padStart(3, '0') === value
    );

    if (localResult) {
      setRemoteSearch(null);
      return;
    }

    try {
      setSearching(true);
      setError(null);
      const result = await fetchPokemonByNameOrId(value);
      setRemoteSearch(result);
    } catch {
      setRemoteSearch(null);
      setError('Nenhum Pokémon encontrado com esse nome ou número.');
    } finally {
      setSearching(false);
    }
  };

  const handleClearSearch = () => {
    setSearch('');
    setRemoteSearch(null);
    setError(null);
  };

  const totalLabel = remoteSearch ? '1 resultado remoto' : `${filteredPokemons.length} exibidos`;

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.container}>
        <View style={styles.hero}>
          <View style={styles.pokeballLine} />
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.eyebrow}>PokeAPI • Expo 56</Text>
              <Text style={styles.title}>Pokédex</Text>
              <Text style={styles.subtitle}>Explore, filtre e consulte detalhes em tempo real.</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeNumber}>{pokemons.length}</Text>
              <Text style={styles.badgeText}>carregados</Text>
            </View>
          </View>
          <SearchBar
            value={search}
            onChangeText={handleChangeSearch}
            onSubmit={handleSearch}
            onClear={handleClearSearch}
            loading={searching}
          />
        </View>

        <TypeFilter selectedType={selectedType} onSelect={setSelectedType} />

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Catálogo</Text>
          <Text style={styles.sectionCounter}>{totalLabel}</Text>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={boot} style={styles.errorButton}>
              <Text style={styles.errorButtonText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingArea}>
            <ActivityIndicator size="large" color="#EF4444" />
            <Text style={styles.loadingText}>Carregando dados da PokeAPI...</Text>
          </View>
        ) : (
          <FlatList
            key={columns}
            data={filteredPokemons}
            keyExtractor={(item) => String(item.id)}
            numColumns={columns}
            renderItem={({ item }) => <PokemonCard pokemon={item} onPress={onSelectPokemon} />}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            columnWrapperStyle={columns > 1 ? styles.columnWrapper : undefined}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.55}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#EF4444" />}
            ListEmptyComponent={
              <EmptyState
                title="Nenhum Pokémon por aqui"
                message="Ajuste o filtro ou faça uma busca por nome ou número."
                actionLabel="Limpar busca"
                onAction={handleClearSearch}
              />
            }
            ListFooterComponent={
              loadingMore && !isSearchActive ? (
                <View style={styles.footerLoading}>
                  <ActivityIndicator color="#EF4444" />
                  <Text style={styles.footerText}>Carregando mais...</Text>
                </View>
              ) : null
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? 10 : 0
  },
  container: {
    flex: 1,
    paddingHorizontal: 16
  },
  hero: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    //marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4
  },
  pokeballLine: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 34,
    borderColor: '#F1F5F9',
    top: -122,
    right: -86
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18
  },
  eyebrow: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1
  },
  title: {
    color: '#0F172A',
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '900',
    letterSpacing: -1.4,
    marginTop: 4
  },
  subtitle: {
    color: '#64748B',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    marginTop: 5,
    maxWidth: 260
  },
  badge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 22,
    paddingHorizontal: 13,
    paddingVertical: 10,
    alignItems: 'center',
    minWidth: 82
  },
  badgeNumber: {
    color: '#B91C1C',
    fontSize: 20,
    fontWeight: '900'
  },
  badgeText: {
    color: '#991B1B',
    fontSize: 10,
    fontWeight: '900'
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 21,
    fontWeight: '900'
  },
  sectionCounter: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '900'
  },
  listContent: {
    paddingBottom: 28
  },
  columnWrapper: {
    gap: 0
  },
  loadingArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12
  },
  loadingText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800'
  },
  footerLoading: {
    paddingVertical: 22,
    alignItems: 'center',
    gap: 8
  },
  footerText: {
    color: '#64748B',
    fontWeight: '800'
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 18,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  errorText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '800'
  },
  errorButton: {
    backgroundColor: '#EF4444',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  errorButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900'
  }
});
