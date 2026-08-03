import { statLabels } from '../constants/pokemonTheme';
import { ApiListResponse, PokemonDetails, PokemonSummary, PokemonTypeName } from '../types/pokemon';
import { capitalize, decimetersToMeters, hectogramsToKg, sanitizeFlavorText } from '../utils/format';

const API_BASE = 'https://pokeapi.co/api/v2';
const artworkBaseUrl = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

const pokemonCache = new Map<number | string, PokemonSummary>();
const detailsCache = new Map<number | string, PokemonDetails>();

const requestJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Falha ao consultar a PokeAPI: ${response.status}`);
  }

  return response.json() as Promise<T>;
};

const getPokemonIdFromUrl = (url: string) => {
  const parts = url.split('/').filter(Boolean);
  return Number(parts[parts.length - 1]);
};

const resolveDisplayName = (apiPokemon: any, fallbackName: string) => {
  const ptName = apiPokemon.names?.find((item: any) => item.language.name === 'pt-BR' || item.language.name === 'pt');
  const enName = apiPokemon.names?.find((item: any) => item.language.name === 'en');
  return ptName?.name ?? enName?.name ?? capitalize(fallbackName);
};

const resolveDescription = (species: any) => {
  const entries = species.flavor_text_entries ?? [];
  const preferred =
    entries.find((item: any) => item.language.name === 'pt-BR') ??
    entries.find((item: any) => item.language.name === 'pt') ??
    entries.find((item: any) => item.language.name === 'en');

  return preferred?.flavor_text
    ? sanitizeFlavorText(preferred.flavor_text)
    : 'Descrição ainda não disponível para este Pokémon.';
};

const resolveGenus = (species: any) => {
  const genera = species.genera ?? [];
  const preferred =
    genera.find((item: any) => item.language.name === 'pt-BR') ??
    genera.find((item: any) => item.language.name === 'pt') ??
    genera.find((item: any) => item.language.name === 'en');

  return preferred?.genus ?? 'Espécie não informada';
};

const mapPokemon = (apiPokemon: any, displayName?: string): PokemonSummary => {
  const id = apiPokemon.id as number;
  const types = apiPokemon.types
    .sort((a: any, b: any) => a.slot - b.slot)
    .map((item: any) => item.type.name as PokemonTypeName);

  return {
    id,
    name: apiPokemon.name,
    displayName: displayName ?? capitalize(apiPokemon.name),
    image: `${artworkBaseUrl}/${id}.png`,
    sprite: apiPokemon.sprites?.front_default ?? `${artworkBaseUrl}/${id}.png`,
    types,
    height: decimetersToMeters(apiPokemon.height),
    weight: hectogramsToKg(apiPokemon.weight),
    baseExperience: apiPokemon.base_experience ?? null,
    stats: apiPokemon.stats.map((item: any) => ({
      name: item.stat.name,
      label: statLabels[item.stat.name] ?? capitalize(item.stat.name),
      value: item.base_stat
    })),
    abilities: apiPokemon.abilities.map((item: any) => capitalize(item.ability.name))
  };
};

export const fetchPokemonByNameOrId = async (nameOrId: string | number): Promise<PokemonSummary> => {
  const key = String(nameOrId).trim().toLowerCase();

  if (pokemonCache.has(key)) {
    return pokemonCache.get(key)!;
  }

  const apiPokemon = await requestJson<any>(`${API_BASE}/pokemon/${key}`);
  const summary = mapPokemon(apiPokemon);

  pokemonCache.set(summary.id, summary);
  pokemonCache.set(summary.name, summary);
  pokemonCache.set(key, summary);

  return summary;
};

export const fetchPokemonPage = async (limit = 24, offset = 0) => {
  const list = await requestJson<ApiListResponse>(`${API_BASE}/pokemon?limit=${limit}&offset=${offset}`);
  const items = await Promise.all(
    list.results.map((item) => {
      const id = getPokemonIdFromUrl(item.url);
      return pokemonCache.get(id) ?? fetchPokemonByNameOrId(id);
    })
  );

  return {
    items: items.sort((a, b) => a.id - b.id),
    nextOffset: list.next ? offset + limit : null,
    count: list.count
  };
};

export const fetchPokemonDetails = async (pokemon: PokemonSummary): Promise<PokemonDetails> => {
  if (detailsCache.has(pokemon.id)) {
    return detailsCache.get(pokemon.id)!;
  }

  const [apiPokemon, species] = await Promise.all([
    requestJson<any>(`${API_BASE}/pokemon/${pokemon.id}`),
    requestJson<any>(`${API_BASE}/pokemon-species/${pokemon.id}`)
  ]);

  const details: PokemonDetails = {
    ...mapPokemon(apiPokemon, resolveDisplayName(species, pokemon.name)),
    description: resolveDescription(species),
    genus: resolveGenus(species),
    habitat: species.habitat?.name ? capitalize(species.habitat.name) : 'Não informado',
    shape: species.shape?.name ? capitalize(species.shape.name) : 'Não informado',
    captureRate: species.capture_rate ?? null,
    isLegendary: Boolean(species.is_legendary),
    isMythical: Boolean(species.is_mythical)
  };

  detailsCache.set(details.id, details);
  detailsCache.set(details.name, details);
  return details;
};
