import { GenerationStudio } from './GenerationStudio';

export default function ImagePage() {
  return (
    <GenerationStudio
      modality="image"
      titleKey="image.title"
      subtitleKey="image.subtitle"
      promptKey="image.prompt"
      placeholderKey="image.prompt.placeholder"
      submitKey="image.generate"
      part2Key="image.part2"
      emptyKey="image.empty"
    />
  );
}
