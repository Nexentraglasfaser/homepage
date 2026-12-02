import type {OperationRecord} from './operations-model';

export function drivingRoute(destination: string) {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', destination);
  url.searchParams.set('travelmode', 'driving');
  url.searchParams.set('dir_action', 'navigate');
  return url.href;
}

export function jobAddress(record: OperationRecord) {
  const sources = (record.sources ?? []).map(row => Object.fromEntries(
    Object.entries(row.fields ?? {}).map(([key, value]) => [key.trim().toLowerCase(), String(value).trim()])
  ));
  const unique = (values: string[]) => {
    const distinct = [...new Set(values.filter(Boolean))];
    return distinct.length === 1 ? distinct[0] : '';
  };
  const cities = sources.map(f => f.ort || f.stadt || f.gemeinde || '').filter(Boolean);
  // These legacy city lists have no separate town column. Mixed-area lists require row-level evidence.
  const cityList = ['Dortmund', 'Warburg'].includes(record.project) &&
    record.sources?.some(s => s.sheet === record.project);
  const city = record.city?.trim() || unique(cities) || (!cities.length && cityList ? record.project : '');
  const matching = sources.filter(f => city && (f.ort || f.stadt || f.gemeinde || '').toLowerCase() === city.toLowerCase());
  const postal = record.postcode?.trim() || unique(matching.map(f => f.plz || f.postleitzahl || ''));
  const postcode = /^\d{5}$/.test(postal) ? postal : '';
  const district = record.district?.trim() || unique(matching.map(f => f.ortsteil || f.stadtteil || ''));
  const cityName = city.toLowerCase();
  const districtName = district.toLowerCase();
  const includesDistrict = cityName === districtName || ['-', ' '].some(separator => cityName.endsWith(separator + districtName));
  const place = city && district && !includesDistrict ? city + '-' + district : city;
  const locality = [postcode, place].filter(Boolean).join(' ');
  const street = record.street?.trim() || '';
  const number = record.number?.trim() || '';
  const address = [street, number].filter(Boolean).join(' ');
  let href: string | undefined;
  if (street && (number || /\d\s*[a-z]?$/i.test(street)) && locality) {
    href = drivingRoute([address, locality, 'Deutschland'].join(', '));
  }
  return {address, locality, href};
}
