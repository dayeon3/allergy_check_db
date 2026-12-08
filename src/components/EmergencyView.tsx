import { useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin, Navigation, Phone } from 'lucide-react';
import { fetchGuides, fetchNearbyHospitals, fetchSymptoms } from '../api';
import type { ActionGuideItem, NearbyHospital, SymptomItem } from '../types';
import { StatusMessage } from './StatusMessage';

interface PresetLocation {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

const PRESET_LOCATIONS: PresetLocation[] = [
  { id: 'seoul-cityhall', label: '서울시청', lat: 37.5663, lng: 126.9779 },
  { id: 'gangnam', label: '강남역', lat: 37.4979, lng: 127.0276 },
  { id: 'hongdae', label: '홍대입구역', lat: 37.5572, lng: 126.9245 },
  { id: 'jamsil', label: '잠실역', lat: 37.5133, lng: 127.1001 },
  { id: 'busan', label: '부산역', lat: 35.1151, lng: 129.0422 },
];

export function EmergencyView() {
  const [symptoms, setSymptoms] = useState<SymptomItem[]>([]);
  const [symptomsLoading, setSymptomsLoading] = useState(true);
  const [symptomsError, setSymptomsError] = useState<string | null>(null);
  const [selectedSymptomIds, setSelectedSymptomIds] = useState<number[]>([]);

  const [guides, setGuides] = useState<ActionGuideItem[]>([]);
  const [guidesLoading, setGuidesLoading] = useState(false);
  const [guidesError, setGuidesError] = useState<string | null>(null);

  const [locationMode, setLocationMode] = useState<'geo' | 'preset'>('preset');
  const [geoStatus, setGeoStatus] = useState<string>('현재 위치를 확인하고 있어요...');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESET_LOCATIONS[0].id);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: PRESET_LOCATIONS[0].lat,
    lng: PRESET_LOCATIONS[0].lng,
  });

  const [hospitals, setHospitals] = useState<NearbyHospital[]>([]);
  const [hospitalsLoading, setHospitalsLoading] = useState(true);
  const [hospitalsError, setHospitalsError] = useState<string | null>(null);

  const resultCardRef = useRef<HTMLElement | null>(null);
  const shouldScrollToResultRef = useRef(false);

  const loadSymptoms = async () => {
    setSymptomsLoading(true);
    setSymptomsError(null);
    try {
      const res = await fetchSymptoms();
      setSymptoms(res.symptoms);
    } catch (err) {
      setSymptomsError(err instanceof Error ? err.message : '증상 목록을 불러오지 못했어요.');
    } finally {
      setSymptomsLoading(false);
    }
  };

  useEffect(() => {
    void loadSymptoms();
  }, []);

  // 브라우저 Geolocation 시도, 실패·미지원·거부 시 기준 위치 선택으로 전환
  const requestGeolocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setLocationMode('preset');
      setGeoStatus('이 브라우저에서는 위치 기능을 지원하지 않아 기준 위치를 사용해요.');
      return;
    }

    setGeoStatus('브라우저에서 현재 위치를 요청하고 있어요...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationMode('geo');
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGeoStatus('내 현재 위치를 기준으로 가까운 응급실을 찾았어요.');
      },
      () => {
        const preset =
          PRESET_LOCATIONS.find((p) => p.id === selectedPresetId) ?? PRESET_LOCATIONS[0];
        setLocationMode('preset');
        setCoords({ lat: preset.lat, lng: preset.lng });
        setGeoStatus('위치 권한이 거부되었거나 사용할 수 없어 선택한 기준 위치를 사용해요.');
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 },
    );
  };

  useEffect(() => {
    requestGeolocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 가장 심한 단계 계산
  const selectedSymptoms = symptoms.filter((s) => selectedSymptomIds.includes(s.symptom_id));
  const highestSeverity = selectedSymptoms.reduce<SymptomItem | null>((maxItem, curr) => {
    if (!maxItem) return curr;
    return curr.level_no > maxItem.level_no ? curr : maxItem;
  }, null);

  useEffect(() => {
    if (!highestSeverity) {
      setGuides([]);
      setGuidesError(null);
      return;
    }

    let cancelled = false;
    setGuidesLoading(true);
    setGuidesError(null);
    fetchGuides(highestSeverity.severity_id)
      .then((res) => {
        if (!cancelled) {
          setGuides(res.guides);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setGuidesError(err instanceof Error ? err.message : '대처 요령을 불러오지 못했어요.');
        }
      })
      .finally(() => {
        if (!cancelled) setGuidesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [highestSeverity?.severity_id]);

  const loadHospitals = async (lat: number, lng: number) => {
    setHospitalsLoading(true);
    setHospitalsError(null);
    try {
      const res = await fetchNearbyHospitals(lat, lng, 5);
      setHospitals(res.hospitals);
    } catch (err) {
      setHospitalsError(err instanceof Error ? err.message : '응급실 정보를 불러오지 못했어요.');
    } finally {
      setHospitalsLoading(false);
    }
  };

  useEffect(() => {
    void loadHospitals(coords.lat, coords.lng);
  }, [coords.lat, coords.lng]);

  const toggleSymptom = (id: number) => {
    setSelectedSymptomIds((prev) => {
      const exists = prev.includes(id);
      if (!exists) {
        shouldScrollToResultRef.current = true;
        return [...prev, id];
      }
      return prev.filter((item) => item !== id);
    });
  };

  useEffect(() => {
    if (!shouldScrollToResultRef.current || !highestSeverity || !resultCardRef.current) {
      return;
    }
    shouldScrollToResultRef.current = false;
    resultCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selectedSymptomIds, highestSeverity]);

  const handlePresetChange = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = PRESET_LOCATIONS.find((p) => p.id === presetId) ?? PRESET_LOCATIONS[0];
    setLocationMode('preset');
    setCoords({ lat: preset.lat, lng: preset.lng });
    setGeoStatus(`기준 위치(${preset.label})를 기준으로 가까운 응급실을 찾았어요.`);
  };

  const isSevere = highestSeverity?.level_no === 3;
  const symptomGroups = [
    { levelNo: 3, fallbackTitle: '중증', subtitle: '즉시 119 신고가 필요한 위급 증상' },
    { levelNo: 2, fallbackTitle: '중등도', subtitle: '진료 및 경과 관찰이 필요한 증상' },
    { levelNo: 1, fallbackTitle: '경증', subtitle: '초기·국소 반응 증상' },
  ]
    .map((group) => {
      const items = symptoms.filter((s) => s.level_no === group.levelNo);
      return {
        ...group,
        title: items[0]?.level_name || group.fallbackTitle,
        items,
      };
    })
    .filter((group) => group.items.length > 0);

  return (
    <div className="space-y-5">
      {/* 맨 위 큰 빨간 "119 전화" 버튼 */}
      <a
        href="tel:119"
        className="flex items-center justify-between gap-4 w-full min-h-[64px] rounded-2xl bg-[#dc2626] text-white px-5 py-4 hover:brightness-95 active:scale-[0.99] transition-transform"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Phone className="w-7 h-7 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="block text-xl sm:text-2xl font-bold leading-tight">119 전화</span>
            <span className="block text-xs sm:text-sm text-white/90 mt-0.5">
              호흡곤란·의식저하·부종 등 위급 시 즉시 전화하세요
            </span>
          </div>
        </div>
        <span className="text-2xl sm:text-3xl font-bold tabular-nums shrink-0">119</span>
      </a>

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">응급 상황 대처 안내</h1>
        <p className="text-sm text-[var(--sub)] mt-1">
          지금 나타난 증상을 모두 고르면 가장 심한 단계에 맞는 대처 요령과 가까운 응급실 5곳을 안내해 드려요.
        </p>
      </div>

      {/* 중증 선택 시 아나필락시스 긴급 경고 */}
      {isSevere && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#dc2626] bg-[var(--danger-bg)] p-4 sm:p-5 flex items-center justify-between gap-4"
        >
          <div>
            <p className="text-lg font-bold text-[var(--danger)]">
              중증 알레르기 반응(아나필락시스 의심)
            </p>
            <p className="text-sm text-[var(--ink)] mt-0.5">
              지금 바로 위 119 전화 버튼으로 신고하고, 아래 대처 요령을 즉시 따라 주세요.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 왼쪽: 증상 체크리스트 + 대처 요령 */}
        <div className="lg:col-span-6 space-y-5">
          <section aria-label="증상 체크리스트">
            <div className="flex items-baseline justify-between mb-2">
              <h2 className="text-lg font-bold">지금 어떤 증상이 있나요?</h2>
              {selectedSymptomIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSymptomIds([])}
                  className="text-xs font-bold text-[var(--sub)] hover:text-[var(--ink)] min-h-[36px] px-2 cursor-pointer"
                >
                  선택 초기화
                </button>
              )}
            </div>

            {symptomsLoading ? (
              <StatusMessage type="loading" message="증상 목록을 불러오고 있어요..." />
            ) : symptomsError ? (
              <StatusMessage
                type="error"
                title="증상 목록을 불러오지 못했어요"
                message={symptomsError}
                onRetry={() => void loadSymptoms()}
              />
            ) : symptoms.length === 0 ? (
              <StatusMessage type="empty" message="등록된 증상 기준 데이터가 없습니다." />
            ) : (
              <div className="space-y-4">
                {symptomGroups.map((group) => {
                  const isGroupSevere = group.levelNo === 3;
                  const headerStyle = isGroupSevere
                    ? 'bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger)]/30'
                    : group.levelNo === 2
                      ? 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
                      : 'bg-[var(--surface)] text-[var(--sub)] border-[var(--line)]';

                  return (
                    <div
                      key={group.levelNo}
                      className="rounded-xl border border-[var(--line)] overflow-hidden"
                    >
                      <div
                        className={`px-3.5 py-2.5 border-b flex flex-wrap items-baseline justify-between gap-2 ${headerStyle}`}
                      >
                        <h3 className="text-sm font-bold">{group.title}</h3>
                        <span className="text-xs opacity-85">{group.subtitle}</span>
                      </div>
                      <ul className="divide-y divide-[var(--line)]">
                        {group.items.map((sym) => {
                          const checked = selectedSymptomIds.includes(sym.symptom_id);
                          return (
                            <li key={sym.symptom_id}>
                              <label className="flex items-center gap-3 min-h-[50px] py-2.5 px-3.5 cursor-pointer hover:bg-[var(--surface)] transition-colors">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSymptom(sym.symptom_id)}
                                  className="w-5 h-5 accent-[#dc2626] shrink-0 cursor-pointer"
                                />
                                <span className="flex-1 text-base text-[var(--ink)]">
                                  {sym.symptom_name}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 대처 요령 */}
          {highestSeverity && (
            <section
              ref={resultCardRef}
              aria-label="심각도별 대처 요령"
              className={`scroll-mt-4 rounded-2xl border-2 p-5 ${
                highestSeverity.level_no === 3
                  ? 'border-[var(--danger)] bg-[var(--danger-bg)]'
                  : 'border-[var(--ink)] bg-[var(--surface)]'
              }`}
            >
              {highestSeverity.level_no === 3 && (
                <a
                  href="tel:119"
                  className="mb-4 flex items-center justify-center gap-2.5 w-full min-h-[56px] rounded-xl bg-[#dc2626] text-white px-4 py-3 text-base sm:text-lg font-bold hover:brightness-95 active:scale-[0.99] transition-transform"
                >
                  <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>지금 바로 119에 전화하세요</span>
                </a>
              )}

              <p className="text-xs font-bold text-[var(--sub)] tabular-nums">
                선택한 증상 {selectedSymptoms.length}개 중 가장 심한 단계
              </p>
              <h2
                className={`text-2xl sm:text-3xl font-bold mt-1 ${
                  highestSeverity.level_no === 3 ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
                }`}
              >
                {highestSeverity.level_name}
              </h2>
              {highestSeverity.description && (
                <p className="text-sm text-[var(--ink)] mt-1.5">{highestSeverity.description}</p>
              )}

              <div className="mt-4">
                {guidesLoading ? (
                  <p className="text-sm text-[var(--sub)]">대처 요령을 불러오고 있어요...</p>
                ) : guidesError ? (
                  <p className="text-sm text-[var(--danger)]">{guidesError}</p>
                ) : guides.length === 0 ? (
                  <p className="text-sm text-[var(--sub)]">등록된 대처 요령이 없습니다.</p>
                ) : (
                  <ol className="divide-y divide-[var(--line)] border-t border-[var(--line)] mt-2">
                    {guides.map((guide) => (
                      <li key={guide.guide_id} className="py-3 flex items-start gap-3">
                        <span className="text-xl font-bold tabular-nums leading-none pt-0.5 w-6 shrink-0">
                          {guide.step_no}
                        </span>
                        <span className="text-sm sm:text-base text-[var(--ink)]">
                          {guide.action_text}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )}
        </div>

        {/* 오른쪽: 가까운 응급실 5곳 */}
        <section aria-label="가까운 응급의료기관" className="lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">가까운 응급실 5곳</h2>
            <button
              type="button"
              onClick={requestGeolocation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 min-h-[44px] text-xs font-bold text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer whitespace-nowrap"
            >
              <LocateFixed className="w-4 h-4" aria-hidden="true" />
              내 현재 위치 다시 찾기
            </button>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-[var(--sub)]">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-[var(--ink)] font-medium">{geoStatus}</p>
                <p className="tabular-nums mt-0.5">
                  적용 좌표: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)} (
                  {locationMode === 'geo' ? '브라우저 현재 위치' : '선택한 기준 위치'})
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="preset-location"
                className="block text-xs font-bold text-[var(--sub)] mb-1"
              >
                기준 위치 직접 선택 (위치 권한이 없을 때)
              </label>
              <select
                id="preset-location"
                value={selectedPresetId}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--ink)] bg-[var(--bg)] px-3 text-sm text-[var(--ink)]"
              >
                {PRESET_LOCATIONS.map((spot) => (
                  <option key={spot.id} value={spot.id}>
                    {spot.label} ({spot.lat}, {spot.lng})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hospitalsLoading ? (
            <StatusMessage type="loading" message="가까운 응급의료기관을 계산하고 있어요..." />
          ) : hospitalsError ? (
            <StatusMessage
              type="error"
              title="응급의료기관 목록을 불러오지 못했어요"
              message={hospitalsError}
              onRetry={() => void loadHospitals(coords.lat, coords.lng)}
            />
          ) : hospitals.length === 0 ? (
            <StatusMessage
              type="empty"
              title="등록된 응급의료기관이 없어요"
              message="관리자 페이지에서 응급의료기관 공공데이터 동기화를 먼저 실행해 주세요."
            />
          ) : (
            <ul className="space-y-3">
              {hospitals.map((h) => {
                const kakaoDirectionsUrl = `https://map.kakao.com/link/to/${encodeURIComponent(
                  h.hospital_name,
                )},${h.latitude},${h.longitude}`;

                return (
                  <li
                    key={h.hospital_id}
                    className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 space-y-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="font-bold text-base text-[var(--ink)]">{h.hospital_name}</h3>
                      <span className="font-bold text-sm text-[var(--safe)] whitespace-nowrap shrink-0 tabular-nums">
                        {Number(h.distance_km).toFixed(1)} km
                      </span>
                    </div>

                    <div className="text-xs sm:text-sm text-[var(--sub)] space-y-0.5">
                      <p>
                        {h.er_level || '응급의료기관'}
                        {h.er_phone ? (
                          <span className="tabular-nums"> · 응급실 {h.er_phone}</span>
                        ) : null}
                      </p>
                      {h.address && <p>{h.address}</p>}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {h.er_phone && (
                        <a
                          href={`tel:${h.er_phone}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--ink)] text-[var(--bg)] px-4 min-h-[44px] text-sm font-bold whitespace-nowrap hover:opacity-90 transition-opacity"
                        >
                          <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                          전화
                        </a>
                      )}
                      <a
                        href={kakaoDirectionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--ink)] bg-[var(--bg)] text-[var(--ink)] px-4 min-h-[44px] text-sm font-bold whitespace-nowrap hover:bg-[var(--surface)] transition-colors"
                      >
                        <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                        길찾기
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
