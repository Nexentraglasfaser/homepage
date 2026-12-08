import type {OperationRecord} from './operations-model';

export function matchingConnectionPlan(record:OperationRecord) {
  const stored = record.connectionPlan;
  const house = stored?.documentedHouse;
  const matchesDocumentedHouse = house && ['street','number','postcode','city'].every(key => {
    const field = key as keyof typeof house;
    return Boolean(house[field]) && house[field] === record[field];
  });
  const sameAddress = record.reference ? stored?.reference === record.reference : Boolean(
    record.id && stored?.recordId === record.id && !stored.reference && (stored.officialReference || matchesDocumentedHouse)
  );
  return sameAddress && stored?.project === record.project ? stored : undefined;
}
